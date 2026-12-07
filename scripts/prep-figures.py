import numpy as np, cv2, json
from PIL import Image
from scipy import ndimage as ndi
im=cv2.imread('jbu.jpg'); s=3840/1600
def disk(r): return cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*r+1,2*r+1)).astype(bool)
def gfilter(I,p,r,eps):
    box=lambda x: cv2.boxFilter(x,-1,(2*r+1,2*r+1))
    mI,mp=box(I),box(p); cov=box(I*p)-mI*mp; var=box(I*I)-mI*mI
    a=cov/(var+eps); b=mp-a*mI; return box(a)*I+box(b)
def skin_prob(roi):
    hsv=cv2.cvtColor(roi,cv2.COLOR_BGR2HSV).astype(np.float32); h=hsv[...,0]*2; sat=hsv[...,1]/255; v=hsv[...,2]/255
    b,g,r=[roi[...,i].astype(np.float32) for i in range(3)]
    return (r>=g)&(g>=b*0.88)&(sat>0.15)&(sat<0.68)&(v>0.30)&((h<42)|(h>345))
def refine(mask,roi,name,max_w,rad=7,eps=2e-3):
    m=mask.copy(); inv=~m; lab,n=ndi.label(inv); sz=ndi.sum(inv,lab,range(1,n+1)); m=m|np.isin(lab,[i+1 for i,v in enumerate(sz) if v<4000])   # only specks are filled, never the gap between arm and body
    m0=ndi.gaussian_filter(m.astype(np.float32),3.2)>0.5                          # rounds off jaggies and stair-steps
    g=gfilter(cv2.cvtColor(roi,cv2.COLOR_BGR2GRAY).astype(np.float32)/255,m0.astype(np.float32),rad,eps)   # snaps the soft edge to the painting's own edges
    al=np.clip((g-0.42)*2.6+0.5,0,1); al=np.where(ndi.binary_erosion(m0,iterations=5),1,al); al=np.where(ndi.binary_dilation(m0,iterations=5),al,0)
    d=ndi.distance_transform_edt(al>0.98); band=(al<0.98)&(al>0.01)
    _,(iy,ix)=ndi.distance_transform_edt(~(al>0.98),return_indices=True)
    rgb=roi.copy(); rgb[band]=roi[iy[band],ix[band]]                               # colour of the edge comes from inside the figure, not the old wall
    ys,xs=np.nonzero(al>0.02); b=(max(0,xs.min()-4),max(0,ys.min()-4),min(al.shape[1],xs.max()+5),min(al.shape[0],ys.max()+5))
    rgbI=Image.fromarray(cv2.cvtColor(rgb,cv2.COLOR_BGR2RGB)).crop(b); aI=Image.fromarray((al*255).astype(np.uint8)).crop(b)
    sc=max_w/rgbI.size[0]; size=(max_w,int(rgbI.size[1]*sc))
    out=Image.merge('RGBA',(*rgbI.resize(size,Image.LANCZOS).split(),aI.resize(size,Image.LANCZOS)))
    out.save(f'new_{name}.webp',quality=92,method=6)
    bg=Image.new('RGBA',out.size,(4,6,14,255)); bg.alpha_composite(out); bg.convert('RGB').save(f'new_{name}_chk.png'); print(name,out.size)
    return out
# ---------------- Adam
x0,y0,x1,y1=[int(v*s) for v in (20,215,700,670)]
roi=im[y0:y1,x0:x1].copy(); m=np.load('adam_mask5.npy').copy(); h,w=m.shape
sk=ndi.binary_closing(ndi.binary_opening(skin_prob(roi),iterations=2),structure=disk(5))
# the gap between arm, torso and thigh: keep only what is skin there, so its edges are the body's own contours (no cut polygon)
gap=np.zeros((h,w),np.uint8); cv2.fillPoly(gap,[(np.array([(560,300),(980,300),(960,470),(780,540),(640,560),(560,520)])+np.array([43,59])).astype(np.int32)],1)
gap=gap>0; m=(m&~gap)|(m&gap&sk)
# under the thigh and calf: the dark ground is not part of him; keep skin plus a thin shadow rim
low=np.zeros((h,w),bool); low[860:1075,300:1300]=True
m=(m&~low)|(m&low&ndi.binary_dilation(sk,iterations=3))
m=ndi.binary_opening(m,structure=disk(5)); lab,n=ndi.label(m); sz=ndi.sum(m,lab,range(1,n+1)); m=lab==1+int(np.argmax(sz))
np.save('adam_mask6.npy',m)
A=refine(m,roi,'adam',1547)
# ---------------- God
X0,Y0,X1,Y1=[int(v*s) for v in (600,20,1585,665)]
roiG=im[Y0:Y1,X0:X1].copy(); mG=np.load('god_mask3.npy').copy()
mG[:int(0.14*mG.shape[0]),int(0.925*mG.shape[1]):]=False
lab,n=ndi.label(mG); sz=ndi.sum(mG,lab,range(1,n+1)); mG=lab==1+int(np.argmax(sz))
G=refine(mG,roiG,'god',1900,rad=9,eps=3e-3)
for k,o in (('adam',A),('god',G)):
    a=np.asarray(o)[...,3]>128; H,W=a.shape
    if k=='adam': ys,xs=np.nonzero(a[:int(0.35*H)]); i=xs.argmax(); print(k,'tip',xs[i]/W,ys[i]/H,'hr',H/W)
    else: ys,xs=np.nonzero(a); i=xs.argmin(); print(k,'tip',xs[i]/W,ys[i]/H,'hr',H/W)
