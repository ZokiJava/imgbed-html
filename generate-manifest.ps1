# generate-manifest.ps1
# 递归扫描本脚本同目录及所有子目录中的图片，生成 manifest.json，
# 供 index.html 读取后为每张图片生成 图床 URL / Markdown / HTML 链接。
#
# 用法:  在 PowerShell 中执行  .\generate-manifest.ps1
#        （无 Node.js 环境时的替代方案）

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot

$imageExts = @('.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.svg', '.ico', '.avif', '.tif', '.tiff')
$skipDirs = @('node_modules', '.git', '.svn', '.hg')

$images = @()
foreach ($file in Get-ChildItem -LiteralPath $root -Recurse -File) {
    $ext = $file.Extension.ToLower()
    if ($imageExts -notcontains $ext) { continue }

    $rel = $file.FullName.Substring($root.Length).TrimStart('\', '/').Replace('\', '/')
    $skip = $false
    foreach ($d in $skipDirs) {
        if ($rel -like "*$d/*" -or $rel -like "$d/*") { $skip = $true; break }
    }
    if ($skip) { continue }

    $folder = ''
    $idx = $rel.LastIndexOf('/')
    if ($idx -gt 0) { $folder = $rel.Substring(0, $idx) }

    $images += [PSCustomObject]@{
        path   = $rel
        name   = [System.IO.Path]::GetFileNameWithoutExtension($file.Name)
        size   = $file.Length
        folder = $folder
    }
}

$images = $images | Sort-Object path

$manifest = [ordered]@{
    generatedAt = (Get-Date).ToUniversalTime().ToString('o')
    count       = @($images).Count
    images      = @($images)
}

$json = $manifest | ConvertTo-Json -Depth 5
$utf8 = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText((Join-Path $root 'manifest.json'), $json, $utf8)

Write-Host "已生成 manifest.json，共 $($images.Count) 张图片"
