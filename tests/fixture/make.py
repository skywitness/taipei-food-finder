# 產生測試用的小圖資檔。店家是 OpenStreetMap 上的真實資料（ODbL），行政區邊界是測試用的方框。
import sys
from xml.sax.saxutils import quoteattr as q
S=[(2094931371,25.034118,121.526528,dict(amenity='restaurant',brand='石二鍋',cuisine='hot_pot',name='石二鍋')),
(2393783453,25.0315274,121.5286731,{'addr:full':'106台北市大安區愛國東路105號','addr:housenumber':'105','addr:street':'愛國東路','amenity':'restaurant','cuisine':'beef_noodle','name':'老張牛肉麵','phone':'+886 2 2396-0927','website':'http://www.lao-zhang.com.tw/'}),
(2426176904,25.0335186,121.5301015,{'addr:full':'106臺北市大安區信義路二段194號','amenity':'restaurant','brand':'鼎泰豐','cuisine':'taiwanese','name':'鼎泰豐','name:en':'Din Tai Fung','opening_hours':'Mo-Fr 10:00-21:00; Sa-Su 09:00-21:00','toilets:wheelchair':'no','wheelchair':'no'}),
(2455453883,25.0343671,121.5275226,dict(amenity='restaurant',name='東門鵝肉攤')),
(2460009740,25.0343976,121.533032,dict(amenity='restaurant',cuisine='japanese',name='大安森林食堂',takeaway='yes')),
(2597965506,25.0330756,121.5301638,{'addr:full':'台北市永康街7巷2號1樓','amenity':'restaurant','name':'大來小館永康旗艦店','opening_hours':'Mo-Th 11:30-14:00,16:30-21:00;Fr-Su 11:30-21:00','phone':'+886-2-2357-9678'}),
(9000000001,25.0,121.46,dict(amenity='restaurant',name='測試界外店')),
(9000000002,25.033847,121.528739,dict(railway='station',station='subway',name='東門'))]
def box(i,a,b,c,d): return [(i,a,b),(i+1,a,d),(i+2,c,d),(i+3,c,b)]
n=[];w=[];r=[]
def node(i,la,lo,t={}): n.append(f'<node id="{i}" version="1" lat="{la}" lon="{lo}">'+''.join(f'<tag k={q(k)} v={q(v)}/>' for k,v in t.items())+'</node>')
for s in S: node(*s)
for k,(name,b) in enumerate([('大安區',(25.01,121.52,25.05,121.56)),]):
    c=box(9100000000+k*10,*b)
    for i,la,lo in c: node(i,la,lo)
    w.append(f'<way id="{91+k}" version="1">'+''.join(f'<nd ref="{i}"/>' for i,_,_ in c+c[:1])+'</way>')
    r.append(f'<relation id="{81+k}" version="1"><member type="way" ref="{91+k}" role="outer"/><tag k="type" v="boundary"/><tag k="boundary" v="administrative"/><tag k="admin_level" v="7"/><tag k="name" v="{name}"/></relation>')
c=box(9200000000,25.0300,121.5400,25.0302,121.5402)
for i,la,lo in c: node(i,la,lo)
w.append('<way id="95" version="1">'+''.join(f'<nd ref="{i}"/>' for i,_,_ in c+c[:1])+'<tag k="amenity" v="cafe"/><tag k="name" v="測試咖啡館"/><tag k="building" v="yes"/><tag k="internet_access" v="wlan"/></way>')
n.sort(key=lambda x:int(x.split('"')[1]))
open(sys.argv[1],'w').write('<?xml version="1.0"?><osm version="0.6" generator="t">'+''.join(n+w+r)+'</osm>')
