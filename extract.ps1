# Regenerate the static browser data from the US decompilation.
$ErrorActionPreference = 'Stop'
$assets = Join-Path $PSScriptRoot '../assets/obseg'
$setup = Get-Content -Raw -LiteralPath "$assets/setup/u/UsetupdestZ.c"
$stan = Get-Content -Raw -LiteralPath "$assets/stan/Tbg_dest_all_p_stanZ.c"
$tiles = foreach ($t in [regex]::Matches($stan,'(?s)StandTile tile_\d+ = \{\s*(0x\w+), (0x\w+),(.*?)\r?\n\};')) {
    $points = foreach ($p in [regex]::Matches($t.Groups[3].Value,'\{(-?\d+), (-?\d+), (-?\d+), (0x\w+)\}')) {
        foreach ($i in 1..4) { [int]$p.Groups[$i].Value }
    }
    if ($points) { ,(@([int]$t.Groups[1].Value,[int]$t.Groups[2].Value) + $points) }
}
$pads = foreach ($m in [regex]::Matches($setup,'(?m)^    \{ \{(.+?)\}, \{(.+?)\}, \{(.+?)\}, "(.*?)", 0')) {
    $values = foreach ($i in 1,3) {foreach ($v in $m.Groups[$i].Value.Split(',')) { [double]$v.TrimEnd('f') }}
    $id = 0
    if ($m.Groups[4].Value -match '^p(\d+)([a-z])(\d*)$') {
        $id = 256*[int]$Matches[1] + 8*([int][char]$Matches[2]-97) + [int]$Matches[3]
    }
    ,($values + $id)
}
# GuardRecord offsets 0x10, 0x12 and 0x14 supply hearing, vision and setup flags.
$actors = foreach ($m in [regex]::Matches($setup,'Guard; index = \d+ \*/\s*.*?_mkword\((\d+), (\d+)\), _mkword\(\d+, (\d+)\), 0xffff(\w+), _mkword\((\d+), (\d+)\), _mkword\((0x[\da-fA-F]+|\d+),')) {
    ,@([int]$m.Groups[1].Value,[int]$m.Groups[2].Value,[int]$m.Groups[3].Value,[Convert]::ToInt32($m.Groups[4].Value,16),([int]$m.Groups[5].Value / 1000.0),[int]$m.Groups[6].Value,[int]$m.Groups[7].Value)
}
$bounds = [regex]::Matches($setup,'(?m)^    \{ \{.+?\}, \{(.+?)\}, \{.+?\}, ".*?", 0, \{(.+?)\}')
$base = $pads.Count - $bounds.Count
function Read-Vector($value) {
    foreach ($v in $value.Split(',')) { [double]$v.TrimEnd('f') }
}
$models = foreach ($m in [regex]::Matches((Get-Content -Raw "$assets/prop/propItemModelFileRecord.inc.c"),'prop/(\w+)/propFileRecord')) { $m.Groups[1].Value }
$objects = foreach ($m in [regex]::Matches($setup,'Type = (?:MultiMonitor|SingleMonitor|StandardProp|Aircraft); index = (\d+) \*/\s*_mkword\((\d+), .*?_mkword\((\d+), (\d+)\), (0x\w+),')) {
    $model = $models[[int]$m.Groups[3].Value]
    $pad = [int]$m.Groups[4].Value
    $flags = [int]$m.Groups[5].Value
    if (!($flags -band 0x100)) { continue }
    if ($pad -ge 10000) {
        $b = $bounds[$pad-10000]
        $placement = $pads[$base+$pad-10000]
        $box = @(Read-Vector $b.Groups[2].Value)
    } else {
        # These props have no placement box. Retain the model radius for a proxy.
        $placement = $pads[$pad]
        $header = Get-Content -Raw "$assets/prop/$model/ModelFileHeader.inc.c"
        $radius = [double][regex]::Match($header,'MODELFILEHEADER\((?:[^,]+,){6}\s*([\d.]+)').Groups[1].Value
        $file = Get-Content -Raw "$assets/prop/$model/propFileRecord.inc.c"
        $size = [double][regex]::Match($file,'PROPFILERECORD\(\w+,\s*([\d.]+)').Groups[1].Value
        if (!$radius -or !$size) {throw "Missing size for $model"}
        $box = @($radius*$size*[int]$m.Groups[2].Value/256)
    }
    ,(@([int]$m.Groups[1].Value,$model,$pad) + $placement + $box)
}
$doors = foreach ($m in [regex]::Matches($setup,'Type = Door; index = (\d+) \*/\s*.*?_mkword\(\d+, (\d+)\)(.*)')) {
    $i = [int]$m.Groups[2].Value
    $b = $bounds[$i]
    $axis = @(Read-Vector $b.Groups[1].Value)
    $box = @(Read-Vector $b.Groups[2].Value)
    $motion=[regex]::Match($m.Groups[3].Value,'(0x\w+), (0x\w+), (0x\w+), (0x\w+), (0x\w+), _mkword\(\d+, (\d+)\), 0x\w+, (\d+),')
    if (!$motion.Success) { throw "Missing door parameters for $i" }
    $motionValues=foreach($j in 1..7){ [int]$motion.Groups[$j].Value }
    ,($pads[$base+$i] + @($axis[0],$axis[2],$box[2],$box[3]) + $motionValues + @($box[4],$box[5],[int]$m.Groups[1].Value,$i))
}
$paths = foreach ($m in [regex]::Matches($setup,'s32 path_table_\d+\[\] = \{ (.*?), -1 \}')) {
    ,@($m.Groups[1].Value.Split(',') | ForEach-Object { [int]$_ })
}
if ($tiles.Count -ne 1844 -or $actors.Count -ne 47 -or $paths.Count -ne 108) {throw "Unexpected counts $($tiles.Count) $($actors.Count) $($paths.Count)"}
$chr = Get-Content -Raw -LiteralPath "$PSScriptRoot/../src/game/chr.c"
$animations = Get-Content -Raw -LiteralPath "$assets/../animationtable_data.c"
function Read-RunSpeed([string]$name) {
    # Reconstruct big-endian animation table offsets, not the ROM animation entries.
    $offset = 0
    foreach ($record in [regex]::Matches($animations,'(?s)u32 ANIM_DATA_(\w+)\[\] =\s*\{(.*?)\}')) {
        $words = $record.Groups[2].Value.Trim().TrimEnd(',').Split(',')
        if ($record.Groups[1].Value -eq $name) {
            $frames = ([int]$words[1]) -shr 16
            $stride = ([int]$words[3]) -shr 16
            if (([int]$words[2]) -ne $descriptor -or ([int]$words[4]) -ne $descriptor+24) {throw "Unexpected offsets for $name"}
            $start = [int]$previous[8] -shr 16
            $width = ([int]$previous[8] -shr 8) -band 255
            $bias = [int]$previous[9] -shr 16
            $stream = -join ($previous[11..($previous.Length-1)] | ForEach-Object { [Convert]::ToString([int]$_,2).PadLeft(32,'0') })
            $sum = 0
            for ($frame=0; $frame -lt ($frames-1); $frame++) {
                $v = [Convert]::ToInt32($stream.Substring($start+$frame*$stride,$width),2)
                if ($v -ge (1 -shl ($width-1))) { $v -= 1 -shl $width }
                $sum += $bias+$v
            }
            return @($sum,$frames)
        }
        $previous = $words
        $descriptor = $offset+20
        $offset += 4*$words.Length
    }
    throw "Missing motion data for $name"
}
$motion = [ordered]@{guard=Read-RunSpeed 'running'; hostage=Read-RunSpeed 'running_one_handed_weapon'}
$deaths = [ordered]@{}
foreach ($part in 'head','chest','stagger') {
    $table = [regex]::Match($chr,"(?s)struct StruckAnim death_$part\[\] = \{(.*?)\};").Groups[1].Value
    $deaths[$part] = @(foreach ($m in [regex]::Matches($table,'PTR_ANIM_(\w+), (\d), ([-\d.]+), ([\d.]+)')) {
        $name = $m.Groups[1].Value
        $len = [regex]::Match($animations,"PTR_ANIM_ENTRY_$name,\s*0x(\w{4})").Groups[1].Value
        if (!$len) {throw "Missing animation $name"}
        $end = [double]$m.Groups[3].Value
        if ($end -lt 0) { $end = [Convert]::ToInt32($len,16)-1 }
        ,@($name,[int]$m.Groups[2].Value,$end,[double]$m.Groups[4].Value)
    })
}
function Read-PathTable($name) {
    foreach ($m in [regex]::Matches($setup,"s32 path_${name}_\d+\[\] = \{ (.*?), -1 \}")) {
        ,@($m.Groups[1].Value.Split(',') | ForEach-Object { [int]$_ })
    }
}
if ($base -ne 177 -or $doors.Count -ne 29 -or $objects.Count -ne 64) { throw "Unexpected placement counts $base $($doors.Count) $($objects.Count)" }
$data = [ordered]@{tiles=$tiles;pads=$pads[0..176];actors=$actors;doors=$doors;objects=$objects;paths=$paths;deaths=$deaths;groups=@(Read-PathTable 'indeces');links=@(Read-PathTable 'neighbors')}
$data.motion = $motion
# chrlvInitActAttack indexes the direction lists in 32 sectors. Keep the
# table order since consecutive attacks skip a repeated entry.
$clips = [ordered]@{}
foreach ($table in [regex]::Matches($chr,'(?s)struct weapon_firing_animation_table ((?:crouched_)?rifle_firing_animation_group\d|D_80030078)\[\] = \{(.*?)\};')) {
    $key = $table.Groups[1].Value.Replace('_firing_animation_group','').Replace('D_80030078','roll')
    $clips[$key] = @(foreach ($row in [regex]::Matches($table.Groups[2].Value,'\{ PTR_ANIM_(\w+),([^}]+)\}')) {
        $name = $row.Groups[1].Value
        $f = $row.Groups[2].Value.Split(',')
        $end = [double]$f[4]
        if ($end -lt 0) {
            $len = [regex]::Match($animations,"PTR_ANIM_ENTRY_$name,\s*0x(\w{4})").Groups[1].Value
            if (!$len) {throw "Missing attack animation $name"}
            $end = [Convert]::ToInt32($len,16)-1
        }
        ,@($name,[double]$f[3],$end,[double]$f[5],[double]$f[6])
        if ($key -eq 'roll' -and $name -eq 'fire_roll_right2') {break}
    })
}
$data.fire = $clips
foreach ($group in 'rifle','crouched_rifle') {
    $directions = [regex]::Matches($chr,"&ptr_${group}_firing_animation_group(\d)")
    if ($directions.Count -ne 32) {throw "Unexpected $group direction table"}
    $data[$group] = -join ($directions | ForEach-Object { $_.Groups[1].Value })
}
$data.motion.walkFire = Read-RunSpeed 'fire_walking'
$data.motion.runFire = Read-RunSpeed 'fire_running'
Set-Content -Encoding ASCII -LiteralPath "$PSScriptRoot/stage.js" -Value ("const stage=" + ($data | ConvertTo-Json -Depth 5 -Compress) + ";")
