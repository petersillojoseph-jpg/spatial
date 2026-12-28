"""Check stream metadata, decode the movie, and inspect PNG headers."""
from pathlib import Path
import sys, os, json, struct, subprocess
root=Path(__file__).resolve().parents[1]
movie=Path(sys.argv[1]) if len(sys.argv)>1 else root/'renders/spatial-demo.mp4'
probe=os.environ.get('FFPROBE','ffprobe')
ffmpeg=os.environ.get('FFMPEG','ffmpeg')
info=json.loads(subprocess.check_output([probe,'-v','error','-show_streams','-show_format','-of','json',movie]))
v,a=info['streams']
assert v['codec_name']=='h264' and a['codec_name']=='aac'
assert (v['width'],v['height'],v['r_frame_rate'])==(2560,1440,'60/1')
duration=410 if os.getenv('EXPANDED') else 260
assert int(v['nb_frames'])==duration*60
assert abs(float(info['format']['duration'])-duration)<.05
assert a['channels']==2 and int(a['sample_rate'])==48000
print('H.264',v['width'],v['height'],v['avg_frame_rate'],v['nb_frames'],'frames',v['duration'],'seconds')
print('AAC',a['channels'],'channels',a['sample_rate'],'Hz',a['duration'],'seconds')
stills=list((root/'screenshots').glob('*.png'))
assert len(stills)==32
if duration==410:
 stills+=list((root/'screenshots/expansion').glob('*.png'))
 assert len(stills)>=55
for f in stills:
 with f.open('rb') as stream: head=stream.read(24)
 assert head[:8]==b'\x89PNG\r\n\x1a\n' and struct.unpack('>II',head[16:])==(2560,1440)
print(len(stills),'PNG stills at 2560 x 1440')
subprocess.run([ffmpeg,'-v','error','-xerror','-i',movie,'-map','0:v','-map','0:a','-f','null','-'],check=True)
print('Full audio and video decode passed')
