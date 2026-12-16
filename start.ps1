param(
    [int]$Port = 8765,
    [switch]$NoBrowser
)

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$Url = "http://127.0.0.1:$Port"

Write-Host "Starting HW-LAB local platform at $Url ..." -ForegroundColor Cyan
if (-not $NoBrowser) {
    Start-Job -ScriptBlock {
        param($TargetUrl)
        Start-Sleep -Seconds 1
        Start-Process $TargetUrl
    } -ArgumentList $Url | Out-Null
}

python "$ScriptDir\server.py" --host 127.0.0.1 --port $Port
