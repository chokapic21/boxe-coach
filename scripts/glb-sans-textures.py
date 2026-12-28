# Retire images et textures d’un fichier GLB (le boxeur n’en a pas besoin : une seule matière posée dans humain.js).
# Usage : python3 scripts/glb-sans-textures.py entree.glb sortie.glb
import json,struct,sys
src,dst=sys.argv[1:3]
d=open(src,'rb').read()
l=struct.unpack('<I',d[12:16])[0]; j=json.loads(d[20:20+l])
o=20+l; bl=struct.unpack('<I',d[o:o+4])[0]; bin_=d[o+8:o+8+bl]
imgviews={im['bufferView'] for im in j.get('images',[]) if 'bufferView' in im}
for k in ['images','textures','samplers']: j.pop(k,None)
for m in j.get('materials',[]):
  pbr=m.get('pbrMetallicRoughness',{})
  for k in list(pbr):
    if k.endswith('Texture'): pbr.pop(k)
  for k in list(m):
    if k.endswith('Texture'): m.pop(k)
# drop meshes we hide? keep. rebuild buffer
newbin=bytearray(); remap={}
views=[]
for i,v in enumerate(j['bufferViews']):
  if i in imgviews: continue
  off=v.get('byteOffset',0); chunk=bin_[off:off+v['byteLength']]
  while len(newbin)%4: newbin.append(0)
  v=dict(v); v['byteOffset']=len(newbin); v['buffer']=0; newbin+=chunk
  remap[i]=len(views); views.append(v)
j['bufferViews']=views
for a in j['accessors']:
  if 'bufferView' in a: a['bufferView']=remap[a['bufferView']]
  if 'sparse' in a: raise SystemExit('sparse')
while len(newbin)%4: newbin.append(0)
j['buffers']=[{'byteLength':len(newbin)}]
js=json.dumps(j,separators=(',',':')).encode()
while len(js)%4: js+=b' '
out=struct.pack('<III',0x46546C67,2,12+8+len(js)+8+len(newbin))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(newbin),0x004E4942)+bytes(newbin)
open(dst,'wb').write(out); print(len(out))
