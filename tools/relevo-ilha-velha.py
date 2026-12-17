import numpy as np
from matplotlib.path import Path
from scipy.ndimage import distance_transform_edt as dist,gaussian_filter as blur
from pathlib import Path as File
out=File('modelos/Ambientes/ilha-velha/3-Topografia')
out.mkdir(exist_ok=True)
x=np.arange(-140,991); y=np.arange(-160,741); X,Y=np.meshgrid(x,y)
def polygon(points):return Path(points).contains_points(np.c_[X.ravel(),Y.ravel()]).reshape(X.shape)
coast=[(0,295),(54,320),(78,375),(48,432),(117,460),(180,548),(270,580),(345,600),(410,567),(480,588),(551,545),(640,561),(722,480),(821,450),(850,395),(786,380),(740,334),(729,295),(800,237),(785,193),(725,212),(654,181),(622,115),(569,117),(540,127),(510,122),(470,104),(433,91),(392,60),(356,0),(289,16),(263,68),(200,94),(166,161),(92,185),(39,164),(14,215)]
main=polygon(coast)
land=main.copy()
for u,v,r in [(543,24,33),(-44,402,23),(906,352,26)]:land|=((X-u)/r)**2+((Y-v)/(.68*r))**2<1
rng=np.random.default_rng(44)
def noise(s):
 n=blur(rng.normal(size=X.shape),s);return n/n.std()
n=noise(5);f=noise(1.3)
def smooth(low,high,value):
 t=np.clip((value-low)/(high-low),0,1)
 return t*t*(3-2*t)

# Five protected arcs. Store the same beach mask used by the coastal profile.
beach=np.zeros_like(X,dtype=float)
for u,v,a,b,angle in [(69,369,70,48,75),(106,181,76,49,9),
                       (469,101,104,56,25),(699,193,77,41,22),(759,336,76,50,62)]:
 c,s=np.cos(np.radians(angle)),np.sin(np.radians(angle))
 along=((X-u)*c+(Y-v)*s)/a
 cross=((Y-v)*c-(X-u)*s)/b
 beach=np.maximum(beach,1-smooth(.66,1.12,np.hypot(along,cross)))
D=blur(dist(land)-dist(~land),9)+(.35*n+.12*f)*beach+(1-beach)*(2.8*n+.86*f)
D-=beach*(5+3*np.sin(X*.029+Y*.021))
def hill(u,v,a,b):return np.exp(-((X-u)/a)**2-((Y-v)/b)**2)
H=(8+129*hill(294,450,109,105)+86*hill(566,410,146,120)+44*hill(700,344,84,102)+48*hill(155,292,96,91)+34*hill(411,300,135,99)+5*n+1.6*f)*np.clip(D/75,0,1)
H=np.maximum(H,D*.09)
H=blur(H,4)
H*=145/H.max()
river=[(315,425),(323,385),(307,346),(331,309),(302,273),(274,259),(246,220),(198,205),(154,206),(114,189),(92,185)]

def stroke(points):
 a=np.zeros_like(land)
 for p,q in zip(points,points[1:]):
  u,v=np.linspace(p,q,300).astype(int).T;a[v+160,u+140]=1
 return dist(~a)
rd=stroke(river)
level=np.interp(X,[90,150,220,270,300,315],[0,2,7,13,20,23])+np.interp(Y,[270,305,312,343,350,380,388,425],[0,2,14,17,36,39,77,86])
H=H+(np.minimum(H,level)-H)*np.exp(-(rd/27)**2)
# Granite shoulders flank the waterfall valley. Break the crest into uneven spurs.
ridge=noise(22)
fault=np.abs(np.sin(.042*X+.016*Y+.44*ridge))
upper=smooth(32,87,H)*smooth(10,41,rd)
H=blur(H,5)+upper*(10*ridge-12*fault+2.6*n)
H+=smooth(10,16,rd)*(1-smooth(22,39,rd))*hill(310,370,105,100)*18
H+=hill(272,455,46,60)*18
# Low village terraces and steep exposed headlands with irregular granite steps.
village=hill(439,134,165,76)
H=H*(1-village)+(.16*D+1.4+.6*ridge)*village
wall=smooth(2,13,D+1.7*n)*(.6+.4*fault)*(9+9*smooth(-1,1,ridge))
rock=np.maximum(0,D)*.23+wall+1.2*f
dry=np.maximum(0,D)*(.091+.022*n)+.3*f
shore=rock*(1-beach)+dry*beach
weight=smooth(13+7*beach,51+9*beach,D)
H=blur(shore*(1-weight)+weight*H,1.3)
H=np.maximum(H,0)
H*=smooth(0,2,D)
H*=145/H.max()
depth=np.maximum(.3,(-D)*(.21+.28*hill(140,558,255,135)+.16*hill(815,423,208,137))*(1+.09*n+.025*f))
depth*=1-.67*hill(499,62,118,88)-.55*hill(104,160,95,68)

# Sample the topographic plan at 2 m intervals. Keep the sea crossing navigable.
depth=depth*(1-beach)+beach*np.maximum(.05,-D)*.105
ground=np.where(D>0,H,-depth)
ground=np.where(D<0,np.minimum(ground,D*(.25-.17*beach)),ground)
ground=np.where((Y<=46)&(abs(X-429)<13),np.minimum(ground,-3.5),ground)
# Cut the channel and export matching cross sections for the surface mesh.
from scipy.interpolate import CubicSpline
from scipy.spatial import cKDTree
import json
axis=np.array(river+[(82,177)])
length=np.r_[0,np.cumsum(np.linalg.norm(np.diff(axis,axis=0),axis=1))]
curve=CubicSpline(length,axis)
s=np.linspace(0,length[-1],int(length[-1]*2)+1)
cx,cy=curve(s).T
tx,ty=curve(s,1).T/np.linalg.norm(curve(s,1),axis=1)
lip=length[1:4]-3
keys=[0,*sum(([d-9,d,d+9,d+27] for d in lip),[]),length[4],length[5],length[6]-3,length[6]+3,length[7],length[8],length[9],length[-1]]
water=np.interp(s,keys,[105,101,100,60,60,59,58,38,38,37,36,22,22,20,14,12,8,6,3,.12,-.24])
pool=sum(np.exp(-((s-d-18)/11)**2) for d in [*lip,length[6]-3])
width=4.6+.55*np.sin(.145*s)+5*pool+smooth(320,385,s)*2
depthRiver=1.5+2*pool+np.maximum(0,-np.gradient(water,s))*2
area=np.s_[310:625,190:525]
distance,idx=cKDTree(curve(s)).query(np.stack((X[area],Y[area]),axis=-1))
ratio=distance/width[idx]
bank=water[idx]+np.clip((ratio-.84)*6,-depthRiver[idx],3.2)+.38*n[area]+.13*f[area]
bank+=smooth(.55,1.55,ratio)*(.95*n[area]+.33*f[area])*smooth(4,22,water[idx])
blend=(1-smooth(1.15,2.8,ratio))*(1-smooth(length[9]-4,length[-1],s[idx]))
ground[area]+=(bank-ground[area])*blend
rows=np.column_stack((cx,cy,-ty,tx,water,width,s))
(out/'rio.json').write_text(json.dumps(rows.round(4).tolist(),separators=(',',':')))
print(length,keys)
with (out/'ilha-velha-2m.bin').open('wb') as stream:
 np.rint(ground[::2,::2]*100).astype('<i2').tofile(stream)
 np.rint(255*beach[::2,::2]).astype('u1').tofile(stream)
