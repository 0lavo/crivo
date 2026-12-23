# Abre cada ficheiro num Edge novo, com cada biblioteca, e grava resultados.txt.
# So usa o que vem com o Windows. Fecha apenas os processos do Edge que ele proprio abre.
param([int]$Porta = 8765, [string]$Ids = '', [string]$Saida = 'resultados.txt')
$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $MyInvocation.MyCommand.Path
$destino = Join-Path $raiz $Saida

$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") |
    Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $edge) { throw 'Nao encontrei o Microsoft Edge.' }

$lista = Get-Content (Join-Path $raiz 'lista.json') -Raw -Encoding UTF8 | ConvertFrom-Json
if ($Ids) { $so = $Ids.Split(','); $lista = $lista | Where-Object { $so -contains [string]$_.id } }
$variantes = @(
    @{ pagina = 'gdv'; modo = 'juntas' },
    @{ pagina = 'gdv'; modo = 'depois' },
    @{ pagina = 'cm'; modo = '' },
    @{ pagina = 'pierre'; modo = '' }
)

$cpu = (Get-CimInstance Win32_Processor | Select-Object -First 1).Name
$ram = [math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB, 1)
$bateria = Get-CimInstance Win32_Battery | Select-Object -First 1
$energia = if (-not $bateria) { 'sem bateria' } elseif ($bateria.BatteryStatus -eq 1) { 'BATERIA' } else { 'ligado' }
$versao = (Get-Item $edge).VersionInfo.ProductVersion
Set-Content $destino "# $cpu | $ram GB | Edge $versao | energia: $energia | $(Get-Date -Format s)" -Encoding UTF8
foreach ($f in $lista) { Add-Content $destino ("# f=$($f.id) grupo=$($f.grupo) linhas=$($f.linhas) alteradas=$($f.alteradas) $($f.nome)") -Encoding UTF8 }

$tipos = @{ '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript'; '.css' = 'text/css'; '.json' = 'application/json; charset=utf-8'; '.wasm' = 'application/wasm' }
$servidor = New-Object System.Net.HttpListener
$servidor.Prefixes.Add("http://localhost:$Porta/")
$servidor.Start()

function Get-ProcessosDoPerfil($perfil) {
    Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -like "*$perfil*" }
}

function Send-Resposta($contexto, [byte[]]$bytes, $tipo, $codigo = 200) {
    $contexto.Response.StatusCode = $codigo
    $contexto.Response.ContentType = $tipo
    $contexto.Response.Headers.Add('Cache-Control', 'no-store')
    $contexto.Response.ContentLength64 = $bytes.Length
    $contexto.Response.OutputStream.Write($bytes, 0, $bytes.Length)
    $contexto.Response.OutputStream.Close()
}

$pendente = $null
$total = @($lista).Count * $variantes.Count
$n = 0
$inicio = Get-Date
try {
    foreach ($f in $lista) {
        foreach ($v in $variantes) {
            $n++
            $falta = if ($n -gt 1) { " | faltam ~$([math]::Ceiling(((Get-Date) - $inicio).TotalMinutes / ($n - 1) * ($total - $n + 1))) min" } else { '' }
            Write-Host "[$n/$total] $($v.pagina) $($v.modo) $($f.nome)$falta"
            $nome = "crivo-medir-$([guid]::NewGuid().ToString('N'))"
            $perfil = Join-Path $env:TEMP $nome
            $url = "http://localhost:$Porta/$($v.pagina).html?f=$($f.id)&modo=$($v.modo)"
            $null = Start-Process $edge -ArgumentList @(
                "--user-data-dir=`"$perfil`"", '--no-first-run', '--no-default-browser-check', '--disable-sync', '--disable-extensions',
                '--disable-features=msEdgeFirstRunExperience', '--js-flags=--expose-gc', '--disable-background-timer-throttling',
                '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--start-maximized', "--app=`"$url`""
            )
            $limite = (Get-Date).AddSeconds(150)
            $feito = $false
            while (-not $feito) {
                if (-not $pendente) { $pendente = $servidor.GetContextAsync() }
                $resta = [int]($limite - (Get-Date)).TotalMilliseconds
                if ($resta -le 0 -or -not $pendente.Wait($resta)) {
                    Add-Content $destino (@{ lib = $v.pagina; modo = $v.modo; f = $f.id; erro = 'sem resposta em 150 s' } | ConvertTo-Json -Compress) -Encoding UTF8
                    break
                }
                $c = $pendente.Result
                $pendente = $null
                try {
                    $caminho = $c.Request.Url.AbsolutePath.TrimStart('/')
                    if ($caminho -eq 'memoria') {
                        $soma = (Get-ProcessosDoPerfil $nome | Measure-Object PrivatePageCount -Sum).Sum
                        Send-Resposta $c ([Text.Encoding]::UTF8.GetBytes("{`"mb`":$([int]($soma / 1MB))}")) 'application/json'
                    } elseif ($caminho -eq 'resultado') {
                        $corpo = (New-Object IO.StreamReader($c.Request.InputStream, [Text.Encoding]::UTF8)).ReadToEnd()
                        Send-Resposta $c ([byte[]]@()) 'text/plain'
                        $r = $corpo | ConvertFrom-Json
                        if ($r.f -eq $f.id -and $r.modo -eq $v.modo) { Add-Content $destino $corpo -Encoding UTF8; $feito = $true }
                    } else {
                        $ficheiro = [IO.Path]::GetFullPath((Join-Path $raiz $caminho))
                        if ($ficheiro.StartsWith($raiz + '\') -and (Test-Path $ficheiro -PathType Leaf)) {
                            $tipo = $tipos[[IO.Path]::GetExtension($ficheiro)]
                            if (-not $tipo) { $tipo = 'application/octet-stream' }
                            Send-Resposta $c ([IO.File]::ReadAllBytes($ficheiro)) $tipo
                        } else {
                            Send-Resposta $c ([byte[]]@()) 'text/plain' 404
                        }
                    }
                } catch {
                    Write-Host "  pedido falhou: $_"
                }
            }
            Get-ProcessosDoPerfil $nome | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
            Start-Sleep -Milliseconds 800
            Remove-Item $perfil -Recurse -Force -ErrorAction SilentlyContinue
        }
    }
    Add-Content $destino '# fim' -Encoding UTF8
    Write-Host "`nAcabou. Traz o ficheiro: $destino"
} finally {
    $servidor.Stop()
}
