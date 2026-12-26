fn main() {
    // Or a new icon would not reach an executable that was already built.
    println!("cargo:rerun-if-changed=icons");
    tauri_build::build()
}
