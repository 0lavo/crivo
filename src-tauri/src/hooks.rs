//! Receives Claude Code's hooks over HTTP, on this computer only. Every answer is empty: the
//! hooks tell what happens and never delay, block or decide anything in Claude Code.

use std::io::{self, BufRead, BufReader, Read, Write};
use std::net::{Shutdown, TcpListener, TcpStream};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};
use tauri::ipc::Channel;

/// The most of a report that is shown.
const REPORT: usize = 200_000;
/// More than a tool that reads or writes a whole file sends.
const LIMIT: u64 = 32 * 1024 * 1024;

/// What of a hook's input crosses to the interface: not the files it reads and writes.
#[derive(Debug, Serialize)]
pub struct Event {
    event: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    agent: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    kind: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    tool: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    call: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    description: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    command: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pattern: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    subagent: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    launched: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    report: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    running: Option<Vec<String>>,
    /// Something other than a subagent runs behind, a shell for one.
    #[serde(skip_serializing_if = "Option::is_none")]
    behind: Option<bool>,
}

/// A hook's input, as Claude Code sends it. What is not named here is left out.
#[derive(Deserialize)]
struct Hook {
    hook_event_name: String,
    agent_id: Option<String>,
    agent_type: Option<String>,
    tool_name: Option<String>,
    tool_use_id: Option<String>,
    #[serde(default)]
    tool_input: Value,
    #[serde(default)]
    tool_response: Value,
    last_assistant_message: Option<String>,
    background_tasks: Option<Vec<Task>>,
}

#[derive(Deserialize)]
struct Task {
    id: String,
    #[serde(rename = "type")]
    kind: String,
}

pub fn event(body: &[u8]) -> Option<Event> {
    let hook: Hook = serde_json::from_slice(body).ok()?;
    let text = |value: &Value, key: &str, limit: usize| {
        let text = value.get(key)?.as_str()?;
        Some(text.chars().take(limit).collect::<String>())
    };
    let input = |key| text(&hook.tool_input, key, 500);
    // A report comes by its own tool, or else it is the last thing the subagent said.
    let report = match hook.tool_name.as_deref() {
        Some("SubagentHandback") => text(&hook.tool_input, "message", REPORT),
        _ if hook.hook_event_name == "SubagentStop" => hook
            .last_assistant_message
            .as_deref()
            .map(|text| text.chars().take(REPORT).collect()),
        _ => None,
    };
    Some(Event {
        description: input("description"),
        command: input("command"),
        path: input("file_path").or_else(|| input("notebook_path")),
        pattern: input("pattern")
            .or_else(|| input("query"))
            .or_else(|| input("url")),
        subagent: input("subagent_type"),
        launched: text(&hook.tool_response, "agentId", 500),
        behind: hook.background_tasks.as_ref().and_then(|tasks| {
            tasks
                .iter()
                .any(|task| task.kind != "subagent")
                .then_some(true)
        }),
        running: hook.background_tasks.map(|tasks| {
            let agents = tasks.into_iter().filter(|task| task.kind == "subagent");
            agents.map(|task| task.id).collect()
        }),
        report,
        event: hook.hook_event_name,
        agent: hook.agent_id,
        kind: hook.agent_type,
        tool: hook.tool_name,
        call: hook.tool_use_id,
    })
}

/// The events the sidebar is built from.
const EVENTS: [&str; 10] = [
    "UserPromptSubmit",
    "PreToolUse",
    "PostToolUse",
    "PostToolUseFailure",
    "PermissionRequest",
    "Stop",
    "StopFailure",
    "Interrupt",
    "SubagentStart",
    "SubagentStop",
];

/// The secret of the session that runs, and where its events go.
type Current = Arc<Mutex<Option<(String, Channel<Event>)>>>;

/// Receives the hooks of one session of `claude` at a time.
#[derive(Default)]
pub struct Hooks {
    current: Current,
    /// Listened to from the first session on; `None` if that failed.
    port: OnceLock<Option<u16>>,
}

impl Hooks {
    /// The settings that make a new `claude` report to `events`; `None` if Crivo cannot listen.
    pub fn settings(&self, events: Channel<Event>) -> Option<String> {
        let port = (*self.port.get_or_init(|| {
            let current = self.current.clone();
            serve(move |path| deliver(&current, path)).ok()
        }))?;
        let mut random = [0u8; 16];
        getrandom::fill(&mut random).ok()?;
        let secret: String = random.iter().map(|byte| format!("{byte:02x}")).collect();
        let url = format!("http://127.0.0.1:{port}/{secret}");
        *self.current.lock().unwrap() = Some((secret, events));
        // Added by `--settings` to the user's own hooks, which go on as before. The time limit
        // is the most that a Crivo that stopped answering can cost each step.
        let hook = json!([{ "hooks": [{ "type": "http", "url": url, "timeout": 2 }] }]);
        let hooks: Map<String, Value> = EVENTS
            .iter()
            .map(|event| (event.to_string(), hook.clone()))
            .collect();
        Some(json!({ "hooks": hooks }).to_string())
    }
}

/// What the body of a request is handed to.
type Receiver = Box<dyn FnOnce(&[u8])>;

/// Who gets what came to `path`: only the session whose secret it is.
fn deliver(current: &Current, path: &str) -> Option<Receiver> {
    let events = match &*current.lock().unwrap() {
        Some((secret, events)) if path.strip_prefix('/') == Some(secret) => events.clone(),
        _ => return None,
    };
    Some(Box::new(move |body| {
        if let Some(event) = event(body) {
            let _ = events.send(event);
        }
    }))
}

/// Listens on a free port of 127.0.0.1. `known` answers `None` to a path it does not know.
fn serve(known: impl Fn(&str) -> Option<Receiver> + Send + Sync + 'static) -> io::Result<u16> {
    let listener = TcpListener::bind(("127.0.0.1", 0))?;
    let port = listener.local_addr()?.port();
    let known = Arc::new(known);
    // Hooks run in parallel: each connection has its thread, so that none waits for another.
    std::thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let known = known.clone();
            std::thread::spawn(move || answer(stream, &*known));
        }
    });
    Ok(port)
}

/// Reads one request and answers it. A request that does not make sense gets no answer, which
/// Claude Code takes as a hook that failed and goes on.
fn answer(stream: TcpStream, known: &dyn Fn(&str) -> Option<Receiver>) -> Option<()> {
    stream.set_read_timeout(Some(Duration::from_secs(5))).ok()?;
    let mut reader = BufReader::new(stream);
    let mut head = (&mut reader).take(16 * 1024);
    let mut line = String::new();
    head.read_line(&mut line).ok()?;
    let path = line.strip_prefix("POST ")?.split(' ').next()?.to_owned();
    let mut length = 0;
    loop {
        line.clear();
        if head.read_line(&mut line).ok()? == 0 {
            return None;
        }
        if line == "\r\n" {
            break;
        }
        if let Some((name, value)) = line.split_once(':')
            && name.eq_ignore_ascii_case("content-length")
        {
            length = value.trim().parse::<u64>().ok()?;
        }
    }
    let length = length.min(LIMIT);
    // Asked before any room is made for the body: only who has the secret gets that.
    let Some(receive) = known(&path) else {
        reply(reader.get_mut(), "404 Not Found")?;
        reader.get_mut().shutdown(Shutdown::Write).ok()?;
        // Thrown away as it comes: closed with it unread, the answer could be lost with it.
        io::copy(&mut reader.take(length), &mut io::sink()).ok()?;
        return Some(());
    };
    let mut body = vec![0; usize::try_from(length).ok()?];
    reader.read_exact(&mut body).ok()?;
    receive(&body);
    reply(reader.get_mut(), "200 OK")
}

fn reply(stream: &mut TcpStream, status: &str) -> Option<()> {
    let reply = format!("HTTP/1.1 {status}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
    stream.write_all(reply.as_bytes()).ok()
}

#[cfg(test)]
mod tests {
    use std::io::{Read, Write};
    use std::net::TcpStream;
    use std::sync::mpsc::channel;

    use super::*;

    /// The answer to a POST, as Claude Code would get it.
    fn post(port: u16, path: &str, body: &str) -> String {
        let mut stream = TcpStream::connect(("127.0.0.1", port)).unwrap();
        let head = format!(
            "POST {path} HTTP/1.1\r\nHost: localhost\r\nContent-Type: application/json\r\ncontent-length: {}\r\n\r\n",
            body.len()
        );
        stream.write_all(head.as_bytes()).unwrap();
        stream.write_all(body.as_bytes()).unwrap();
        let mut answer = String::new();
        stream.read_to_string(&mut answer).unwrap();
        answer
    }

    fn read(json: &str) -> serde_json::Value {
        serde_json::to_value(event(json.as_bytes()).unwrap()).unwrap()
    }

    #[test]
    fn keeps_of_each_hook_only_what_the_sidebar_shows() {
        let step = read(
            r#"{"hook_event_name":"PreToolUse","session_id":"s","cwd":"C:/r","agent_id":"a1",
            "agent_type":"explorer","tool_name":"Write","tool_use_id":"t1",
            "tool_input":{"file_path":"C:/r/a.ts","content":"a whole file"}}"#,
        );
        assert_eq!(
            step,
            json!({"event":"PreToolUse","agent":"a1","kind":"explorer","tool":"Write","call":"t1","path":"C:/r/a.ts"})
        );

        let launched = read(
            r#"{"hook_event_name":"PostToolUse","tool_name":"Agent","tool_use_id":"t2",
            "tool_input":{"description":"Find the dates","subagent_type":"explorer","prompt":"long"},
            "tool_response":{"agentId":"a1","status":"async_launched"}}"#,
        );
        assert_eq!(launched["launched"], "a1");
        assert_eq!(launched["description"], "Find the dates");
        assert_eq!(launched["subagent"], "explorer");

        let handed = read(
            r#"{"hook_event_name":"PreToolUse","agent_id":"a1","tool_name":"SubagentHandback",
            "tool_input":{"message":"the report\n<b>as it came</b>"}}"#,
        );
        assert_eq!(handed["report"], "the report\n<b>as it came</b>");

        let stopped = read(
            r#"{"hook_event_name":"SubagentStop","agent_id":"a1","agent_type":"",
            "last_assistant_message":"closing words"}"#,
        );
        assert_eq!(stopped["report"], "closing words");
        assert_eq!(stopped["kind"], "");

        // Only the subagents still at work, of all that runs behind.
        let waiting = read(
            r#"{"hook_event_name":"Stop","last_assistant_message":"done for now",
            "background_tasks":[{"id":"a2","type":"subagent"},{"id":"b1","type":"shell"}]}"#,
        );
        assert_eq!(
            waiting,
            json!({"event":"Stop","running":["a2"],"behind":true})
        );
        let alone = read(
            r#"{"hook_event_name":"Stop","background_tasks":[{"id":"a2","type":"subagent"}]}"#,
        );
        assert_eq!(alone, json!({"event":"Stop","running":["a2"]}));

        let long = "é".repeat(5000);
        let cut = read(&format!(
            r#"{{"hook_event_name":"PreToolUse","tool_name":"Bash","tool_input":{{"command":"{long}"}}}}"#
        ));
        assert_eq!(cut["command"].as_str().unwrap().chars().count(), 500);
        assert!(event(b"not json").is_none());
    }

    #[test]
    fn a_hook_reaches_the_session_it_was_set_up_for_and_not_a_later_one() {
        let (sent, received) = channel();
        let events = Channel::<Event>::new(move |_| {
            sent.send(()).unwrap();
            Ok(())
        });
        let hooks = Hooks::default();
        // Where the settings tell Claude Code to send each event, for at most 2 seconds.
        let address = |settings: String| {
            let settings: serde_json::Value = serde_json::from_str(&settings).unwrap();
            let all = settings["hooks"].as_object().unwrap();
            assert_eq!(all.len(), EVENTS.len());
            // A turn that an API error cuts short ends with this one, and no `Stop`.
            assert!(all.contains_key("StopFailure"));
            let hook = &settings["hooks"]["Stop"][0]["hooks"][0];
            assert_eq!(hook["type"], "http");
            assert_eq!(hook["timeout"], 2);
            let url = hook["url"].as_str().unwrap();
            let rest = url.strip_prefix("http://127.0.0.1:").unwrap();
            let (port, secret) = rest.split_once('/').unwrap();
            assert_eq!(secret.len(), 32);
            (port.parse::<u16>().unwrap(), format!("/{secret}"))
        };
        let body = r#"{"hook_event_name":"Stop"}"#;

        let (port, path) = address(hooks.settings(events.clone()).unwrap());
        assert!(post(port, &path, body).starts_with("HTTP/1.1 200"));
        assert!(received.try_recv().is_ok());

        let (again, other) = address(hooks.settings(events).unwrap());
        assert_eq!(again, port);
        assert_ne!(other, path);
        assert!(post(port, &path, body).starts_with("HTTP/1.1 404"));
        assert!(received.try_recv().is_err());
    }

    #[test]
    fn an_unknown_path_is_refused_before_its_body_is_read() {
        let port = serve(|_| None).unwrap();
        let mut stream = TcpStream::connect(("127.0.0.1", port)).unwrap();
        // 32 MB announced and not one byte sent: a server that made room for them would wait.
        let head = format!("POST /guess HTTP/1.1\r\nContent-Length: {LIMIT}\r\n\r\n");
        stream.write_all(head.as_bytes()).unwrap();
        stream
            .set_read_timeout(Some(Duration::from_secs(2)))
            .unwrap();
        let mut answer = [0u8; 12];
        stream.read_exact(&mut answer).unwrap();
        assert_eq!(&answer, b"HTTP/1.1 404");
    }

    #[test]
    fn answers_empty_and_hands_over_only_what_came_to_a_known_path() {
        let (sent, received) = channel();
        let port = serve(move |path| {
            let sent = sent.clone();
            (path == "/secret")
                .then(|| Box::new(move |body: &[u8]| sent.send(body.to_vec()).unwrap()) as Receiver)
        })
        .unwrap();

        let body = "{\"note\": \"ção\"}";
        let answer = post(port, "/secret", body);
        assert!(answer.starts_with("HTTP/1.1 200 OK\r\n"), "{answer:?}");
        assert!(answer.contains("Content-Length: 0\r\n"), "{answer:?}");
        assert!(answer.ends_with("\r\n\r\n"), "{answer:?}");
        assert_eq!(received.try_recv().unwrap(), body.as_bytes());

        assert!(post(port, "/guess", body).starts_with("HTTP/1.1 404"));
        assert!(received.try_recv().is_err());
    }
}
