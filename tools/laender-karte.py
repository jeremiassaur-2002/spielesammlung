# Erzeugt src/laender/form.js: die Weltkarte mit eigener Einteilung in 36 Gebiete.
# Quelle: Natural Earth (gemeinfrei) aus dem npm-Paket world-atlas 2.0.2, Datei countries-50m.json.
# Aufruf: python3 tools/laender-karte.py countries-50m.json src/laender/form.js   (braucht shapely)
import json, math, re, sys, random
from shapely.geometry import shape, Polygon, MultiPolygon, LineString, Point, box
from shapely.ops import unary_union, transform, linemerge
from shapely import affinity
from shapely.validation import make_valid
T=json.load(open(sys.argv[1])); s,t=T['transform']['scale'],T['transform']['translate']
arcs=[]
for a in T['arcs']:
    x=y=0; L=[]
    for dx,dy in a: x+=dx;y+=dy; L.append((x*s[0]+t[0],y*s[1]+t[1]))
    arcs.append(L)
def ring(r):
    o=[]
    for i in r:
        a=arcs[i] if i>=0 else arcs[~i][::-1]
        o+= a[1:] if o else a
    xs=[x for x,_ in o]
    return [(x+360 if x<0 else x,y) for x,y in o] if max(xs)-min(xs)>180 else o
P=[]
for g in T['objects']['countries']['geometries']:
    A=g.get('arcs') or []; polys=[A] if g['type']=='Polygon' else A
    for p in polys:
        R=[ring(r) for r in p]
        if len(R[0])<4: continue
        q=make_valid(Polygon(R[0],[r for r in R[1:] if len(r)>3]))
        for k in getattr(q,'geoms',[q]):
            if k.geom_type=='Polygon': P.append((g['properties']['name'],k))
def rnd(seed,pts,n=5,amp=1.2):
    r=random.Random(seed); o=[pts[0]]
    for a,b in zip(pts,pts[1:]):
        for i in range(1,n+1):
            f=i/n; j=amp if i<n else 0
            o.append((a[0]+(b[0]-a[0])*f+r.uniform(-j,j),a[1]+(b[1]-a[1])*f+r.uniform(-j,j)))
    return o
W=lambda seed,pts,**k: rnd(seed,pts,**k)
def west(seed,pts,**k):  # Fläche links (westlich) einer von N nach S laufenden Linie
    L=W(seed,pts,**k); return Polygon([(-400,90)]+[(L[0][0],90)]+L+[(L[-1][0],-90),(-400,-90)])
def nord(seed,pts,**k):  # Fläche nördlich einer von W nach O laufenden Linie
    L=W(seed,pts,**k); return Polygon([(-400,90),(-400,L[0][1])]+L+[(400,L[-1][1]),(400,90)])
cut={ 'ca':west(1,[(-104,85),(-108,70),(-101,60),(-103,48)]), 'us1':west(2,[(-104,50),(-105,40),(-103,28)]), 'us2':west(3,[(-90,49),(-88,42),(-85,36),(-86,29)]),
 'ru1':west(4,[(66,82),(66,68),(60,58),(59,50)]), 'ru2':west(5,[(100,84),(96,70),(92,60),(93,49)]), 'ru3':west(6,[(138,84),(135,70),(128,60),(127,49)]),
 'cn':nord(7,[(72,36.5),(90,36),(103,38),(113,40),(123,39)]), 'cl':nord(8,[(-80,-27),(-60,-27)]), 'br':nord(9,[(-75,-10),(-56,-14),(-46,-11),(-32,-9)]), 'cg':nord(10,[(5,5),(40,5)]) }
D={'Rocky Mountains':[],'Mississippi':[]}
M={
'Karibik':'Guatemala Belize Honduras|El Salvador|Nicaragua|Costa Rica|Panama|Cuba|Haiti|Dominican Rep.|Jamaica|Puerto Rico|Bahamas|Trinidad and Tobago|Colombia|Venezuela|Guatemala|Belize|Honduras',
'Mexiko':'Mexico','Amazonas':'Guyana|Suriname|Brazil','Anden':'Ecuador|Peru|Bolivia','Pampa':'Argentina|Uruguay|Paraguay|Falkland Is.',
'Nordmeer':'Greenland|Iceland|Faeroe Is.','Biskaya':'Spain|Portugal|France|Andorra','Nordsee':'United Kingdom|Ireland|Belgium|Netherlands|Luxembourg|Germany|Denmark|Isle of Man',
'Ostsee':'Norway|Sweden|Finland|Estonia|Latvia|Lithuania|Poland|Belarus|Åland',
'Donau':'Czechia|Slovakia|Austria|Switzerland|Hungary|Italy|Slovenia|Croatia|Bosnia and Herz.|Serbia|Kosovo|Montenegro|Macedonia|North Macedonia|Albania|Greece|Bulgaria|Romania|Moldova|Ukraine|Liechtenstein|San Marino|Malta',
'Atlas':'Morocco|W. Sahara|Algeria|Tunisia','Nil':'Libya|Egypt|Sudan','Arabien':'Saudi Arabia|Yemen|Oman|United Arab Emirates|Qatar|Kuwait|Bahrain',
'Euphrat':'Turkey|Syria|Lebanon|Israel|Palestine|Jordan|Iraq|Iran|Georgia|Armenia|Azerbaijan|Cyprus|N. Cyprus',
'Sahel':'Mauritania|Mali|Niger|Chad|Senegal|Gambia|Guinea-Bissau|Guinea|Sierra Leone|Liberia|Côte d\'Ivoire|Burkina Faso|Ghana|Togo|Benin|Nigeria',
'Kongo':'Cameroon|Central African Rep.|Eq. Guinea|Gabon|Congo|Dem. Rep. Congo|Angola|Zambia|Rwanda|Burundi',
'Kilimandscharo':'Ethiopia|Eritrea|Djibouti|Somalia|Somaliland|Kenya|Uganda|S. Sudan|Tanzania',
'Kalahari':'Namibia|Botswana|South Africa|Lesotho|eSwatini|Zimbabwe|Mozambique|Malawi|Madagascar',
'Seidenstraße':'Kazakhstan|Uzbekistan|Turkmenistan|Kyrgyzstan|Tajikistan|Afghanistan|Baikonur',
'Ganges':'India|Pakistan|Nepal|Bhutan|Bangladesh|Sri Lanka|Siachen Glacier',
'Gobi':'Mongolia','Fuji':'Japan|South Korea|North Korea','Mekong':'Myanmar|Thailand|Laos|Vietnam|Cambodia',
'Sunda':'Malaysia|Brunei|Indonesia|Timor-Leste|Philippines|Taiwan|Singapore','Outback':'Australia|Ashmore and Cartier Is.','Südsee':'Papua New Guinea|New Zealand|Fiji|Solomon Is.|Vanuatu|New Caledonia'}
of={n:k for k,v in M.items() for n in v.split('|')}
R={}
add=lambda k,g: R.setdefault(k,[]).append(g)
def halb(g,c,a,b): add(a,g.intersection(cut[c])); add(b,g.difference(cut[c]))
rest=set()
for n,g in P:
    c=g.representative_point(); x,y=c.x,c.y
    if n=='Antarctica' or n.startswith('Fr. S.'): continue
    if x<-170 and y>50: g=affinity.translate(g,360); x+=360
    elif x<-150 and y<30: continue
    if n=='United States of America':
        if y>50: add('Yukon',g)
        else: add('Rocky Mountains',g.intersection(cut['us1'])); o=g.difference(cut['us1']); add('Mississippi',o.intersection(cut['us2'])); add('Appalachen',o.difference(cut['us2']))
    elif n=='Canada': halb(g,'ca','Yukon','Hudsonbucht')
    elif n=='Russia':
        if 31<x<37 and y<47: add('Donau',g); continue
        if x<25: add('Ostsee',g); continue
        add('Wolga',g.intersection(cut['ru1'])); o=g.difference(cut['ru1']); add('Taiga',o.intersection(cut['ru2'])); o=o.difference(cut['ru2']); add('Baikal',o.intersection(cut['ru3'])); add('Beringmeer',o.difference(cut['ru3']))
    elif n=='China': halb(g,'cn','Gobi','Jangtse')
    elif n=='Chile': halb(g,'cl','Anden','Pampa')
    elif n=='France' and x<-20: add('Amazonas' if y<8 and x<-50 and x>-56 else '_',g)
    elif n in('Norway',) and y>74: add('Nordmeer',g)
    elif n=='Indonesia' and x>130.5 and y<1: add('Südsee',g)
    elif n in('Spain','Portugal') and x<-12: continue
    elif n=='Netherlands' and x<-20: continue
    elif n=='United Kingdom' and y<40: continue
    elif n=='Ecuador' and x<-85: continue
    elif n in of: add(of[n],g)
    else: rest.add(n)
R.pop('_',None)
Z=[('Polarkreis',['Yukon','Hudsonbucht','Nordmeer','Beringmeer']),('Nordamerika',['Rocky Mountains','Mississippi','Appalachen','Mexiko']),('Südamerika',['Karibik','Amazonas','Anden','Pampa']),('Europa',['Biskaya','Nordsee','Ostsee','Donau']),('Sahara und Orient',['Atlas','Nil','Euphrat','Arabien']),('Afrika',['Sahel','Kongo','Kilimandscharo','Kalahari']),('Nordasien',['Wolga','Taiga','Baikal','Seidenstraße']),('Ostasien',['Gobi','Jangtse','Fuji','Ganges']),('Inselwelt',['Mekong','Sunda','Outback','Südsee'])]
names=[n for _,v in Z for n in v]; assert set(names)==set(R),(set(names)^set(R))
G={k:unary_union([make_valid(g).buffer(.06) for g in v if not g.is_empty]).buffer(-.05) for k,v in R.items()}


# ---------- Ausgabe: 1 Grad Länge = 10 Einheiten, Miller-Zylinderprojektion, 170 Grad West bis 190 Grad Ost ----------
W0,E0,N0,S0=-170,190,77,-54
my=lambda y:-math.degrees(1.25*math.log(math.tan(math.pi/4+.4*math.radians(max(-80,min(84,y))))))
top,bot=my(N0),my(S0)
px=lambda x:(x-W0)*10
py=lambda y:(my(y)-top)*10
H=round((bot-top)*10)
fen=box(-20,-20,3620,H+20)
def pfad(g):
    g=transform(lambda xs,ys,zs=None: tuple(zip(*[(px(a),py(b)) for a,b in zip(xs,ys)])),g).intersection(fen)
    g=g.buffer(1.8,quad_segs=2).buffer(-1.8,quad_segs=2).simplify(1.3)
    d='';bb=[]
    for q in sorted(getattr(g,'geoms',[g]),key=lambda q:-q.area if q.geom_type=='Polygon' else 0):
        if q.geom_type!='Polygon' or q.area<22: continue
        for ri in [q.exterior]+[h for h in q.interiors if Polygon(h).area>90]:
            c=[(round(x),round(y)) for x,y in ri.coords[:-1]]
            c=[p for i,p in enumerate(c) if p!=c[i-1]]
            if len(c)<3: continue
            t='M%d %d'%c[0]; k='l'
            for a,b in zip(c,c[1:]):
                dx,dy=b[0]-a[0],b[1]-a[1]
                t+=k+str(dx)+('' if dy<0 else ' ')+str(dy); k='' if (dx:=0) else ' '
            d+=re.sub(r' -','-',t)+'z'
        bb.append(q.bounds)
    m=max(getattr(g,'geoms',[g]),key=lambda q:q.area).bounds
    return d,[round(v) for v in m]
P2={k:pfad(g) for k,g in G.items()}
land=[(a,b) for i,a in enumerate(names) for b in names[i+1:] if G[a].buffer(.15).intersection(G[b].buffer(.15)).area>.5]
out='// Erzeugt mit tools/laender-karte.py, nicht von Hand ändern. Umrisse: Natural Earth (gemeinfrei), über world-atlas.\n'
out+='// Eigene Einteilung in 36 Gebiete. 10 Einheiten sind ein Längengrad, links ist 170 Grad West.\n'
out+=f'export const W = 3600;\nexport const H = {H};\n'
out+='// Name: [Umriss, Rahmen der größten Fläche]\nexport const FORM = {\n'+''.join(f"  {json.dumps(n,ensure_ascii=False)}: ['{P2[n][0]}', {json.dumps(P2[n][1])}],\n" for n in names)+'};\n'
out+='// Gemeinsame Grenzen an Land, aus den Umrissen berechnet.\nexport const LAND = '+json.dumps(land,ensure_ascii=False).replace('"',"'")+';\n'
open(sys.argv[2],'w').write(out)
print(len(out),H,len(land))
