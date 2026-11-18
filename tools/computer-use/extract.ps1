# Run on the Windows x64 machine where the Codex MSIX is installed.
$ErrorActionPreference = 'Stop'
$package = Get-AppxPackage -Name OpenAI.Codex | Where-Object Architecture -eq X64 |
    Sort-Object { [version]$_.Version } -Descending | Select-Object -First 1
if (!$package) { throw 'OpenAI.Codex for Windows x64 was not found for this user.' }

$sky = Join-Path $package.InstallLocation 'app/resources/cua_node/bin/node_modules/@oai/sky'
$source = Join-Path $sky 'bin/windows/swift/x64'
$name = "codex-computer-use-$($package.Version)-win-x64"
$dist = Join-Path $PSScriptRoot 'dist'
$destination = Join-Path $dist $name
$null = New-Item -ItemType Directory -Path $destination -Force
$files = foreach ($file in 'codex-computer-use-swift.exe','MSVCP140.dll','VCRUNTIME140.dll','VCRUNTIME140_1.dll') {
    $original = Join-Path $source $file
    $copy = Join-Path $destination $file
    $hash = (Get-FileHash -LiteralPath $original -Algorithm SHA256).Hash
    Copy-Item -LiteralPath $original -Destination $copy -Force
    if ((Get-FileHash -LiteralPath $copy -Algorithm SHA256).Hash -ne $hash) { throw "Copy mismatch: $file" }
    [ordered]@{ name = $file; sha256 = $hash; bytes = (Get-Item -LiteralPath $copy).Length }
}
$manifest = [ordered]@{
    package = $package.PackageFullName
    skyVersion = (Get-Content -Raw -LiteralPath (Join-Path $sky 'package.json') | ConvertFrom-Json).version
    source = 'app/resources/cua_node/bin/node_modules/@oai/sky/bin/windows/swift/x64'
    files = @($files)
}
$manifest | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath (Join-Path $destination 'source.json') -Encoding utf8
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'README.md') -Destination $destination -Force
$contents = @($files | ForEach-Object { Join-Path $destination $_.name }) +
    @((Join-Path $destination 'source.json'), (Join-Path $destination 'README.md'))
$zip = Join-Path $dist "$name.zip"
Compress-Archive -LiteralPath $contents -DestinationPath $zip -Force
Write-Output $zip
