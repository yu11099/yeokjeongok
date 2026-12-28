"""원곡을 멜로디(lead)와 반주(back)로 나눈다. Demucs(MIT)를 쓴다.  python scripts/split.py 폴더 후보 ..."""
import sys,torch,soundfile as sf,numpy as np,time
from demucs.pretrained import get_model
from demucs.apply import apply_model
torch.set_num_threads(2); m=get_model('htdemucs').eval()
import torchaudio.functional as F
D = sys.argv[1]
for n in sys.argv[2:]:
    t=time.time(); y,sr=sf.read(f'{D}/{n}.wav'); x=F.resample(torch.tensor(y.T,dtype=torch.float32),sr,44100); r=x.mean(0); 
    with torch.inference_mode(): s=apply_model(m,((x-r.mean())/r.std())[None],overlap=.2,split=True)[0]*r.std()
    d=dict(zip(m.sources,s)); lead=d['other']+d['vocals']; lead=lead[...,:x.shape[-1]]; back=x-lead
    sf.write(f'{D}/{n}.lead.wav',lead.T.numpy(),44100); sf.write(f'{D}/{n}.back.wav',back.T.numpy(),44100)
    db=lambda v:float(10*torch.log10((v**2).mean()+1e-9)); print(n,round(time.time()-t),'s',{k:round(db(v),1) for k,v in d.items()},flush=True)
