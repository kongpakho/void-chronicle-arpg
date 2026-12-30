$ErrorActionPreference='Stop'
$env:BLENDER_USER_RESOURCES=Join-Path (Get-Location) 'art_raw/a2/config'
$dir=Join-Path (Get-Location) 'art_raw/a2/tools'
New-Item -ItemType Directory -Force $dir | Out-Null
$pkg='blender-4.5.18-windows-x64'
$zip=Join-Path $dir "$pkg.zip"
$exe=Join-Path $dir "$pkg/blender.exe"
if(!(Test-Path $exe)){
 if(!(Test-Path $zip)){Invoke-WebRequest -Uri "https://download.blender.org/release/Blender4.5/$pkg.zip" -OutFile $zip -TimeoutSec 360}
 (Get-Item $zip).Length
 if((Get-FileHash $zip -Algorithm SHA256).Hash -ne 'a30713554b8fe83e92114d7792a75cbc5204333b6edd886852c82195572a6c34'){throw 'Checksum mismatch'}
 [IO.Compression.ZipFile]::ExtractToDirectory($zip,$dir)
}
& $exe -b --factory-startup --python-exit-code 1 --python-expr "import bpy; print(bpy.app.version_string, bpy.ops.export_scene.gltf.get_rna_type().name)"
if($LASTEXITCODE){throw 'Blender failed'}
$ErrorActionPreference='Stop'
$h=@{'User-Agent'='VoidChronicle-A2/1.0 local game art research'}
$root='art_raw/a2/maps'
New-Item -ItemType Directory -Force public/a2 | Out-Null
New-Item -ItemType Directory -Force $root | Out-Null
foreach($id in 'stone_pathway_02','monastery_stone_floor','mossy_rock'){
 $meta=Invoke-RestMethod "https://api.polyhaven.com/info/$id" -Headers $h
 $meta|Select-Object name,dimensions,authors|ConvertTo-Json -Depth 4
 $f=Invoke-RestMethod "https://api.polyhaven.com/files/$id" -Headers $h
 $label=@{stone_pathway_02='flags';monastery_stone_floor='masonry';mossy_rock='lichen'}[$id]
 foreach($channel in 'Diffuse','nor_gl','arm'){
  if($label -ne 'masonry' -and $channel -ne 'Diffuse'){continue}
  $size=if($label -eq 'flags'){'4k'}elseif($label -eq 'lichen'){'1k'}else{'2k'}
  $item=$f.$channel.$size.jpg
  $p="$root/$label-$channel.jpg"
  Invoke-WebRequest $item.url -OutFile $p -Headers $h -TimeoutSec 90
  if((Get-FileHash -LiteralPath $p -Algorithm MD5).Hash -ne $item.md5){throw "asset mismatch $p"}
  $item.url
  if($label -eq 'flags'){continue}
  ffmpeg -nostdin -loglevel error -y -i $p -c:v libwebp -lossless 0 -q:v 91 "public/a2/$label-$channel.webp"
  if($LASTEXITCODE){throw "Texture error"}
 }
}
& $exe -b --factory-startup --python-exit-code 1 -P scripts/a2-abbey.py
if($LASTEXITCODE){throw 'Export failed'}
& $exe -b --factory-startup --python-exit-code 1 -P scripts/a2-vestments.py
if($LASTEXITCODE){throw 'Armour export failed'}
