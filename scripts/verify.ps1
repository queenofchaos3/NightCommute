$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
if ($args -contains '-Synopsis') {
  & '.venv/Scripts/python.exe' -c "from pypdf import PdfReader; import sys; sys.stdout.reconfigure(encoding='utf-8'); print(''.join(p.extract_text() for p in PdfReader('Mini_Project_Synopsis.pdf').pages))"
  if ($LASTEXITCODE) { exit $LASTEXITCODE }
}
& '.venv/Scripts/python.exe' scripts/icons.py
if ($LASTEXITCODE) { exit $LASTEXITCODE }
npm.cmd run build
if ($LASTEXITCODE) { exit $LASTEXITCODE }
$env:NIGHTCOMMUTE_INTEGRATION = '1'
npm.cmd test
exit $LASTEXITCODE

