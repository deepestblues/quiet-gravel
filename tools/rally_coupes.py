"""Fastback and Group B longtail bodies for rally_models.py (+Z forward)."""
from rally_models import *


def _round(m, centre, mat, profile, rear=False, cap=True, segments=16):
    """Turn a lens, trim ring or exhaust tip on its own fore/aft axis."""
    angle = -math.pi/2 if rear else math.pi/2
    m.add(kit.lathe(profile,segments,(False,cap)),mat,kit.T(centre,(angle,0,0)))


def _spot(m, point, r, yellow=True, length=.095):
    _round(m,point,RUBBER,[(r*.86,-length),(r*1.12,-.044),(r*1.12,-.011),
                            (r*1.05,.001)],cap=False)
    _round(m,point,STEEL if yellow else SILVER,
           [(r*1.077,-.014),(r*1.09,.004),(r,.014),(r*.94,.009)],cap=False)
    _round(m,point,'#e19931' if yellow else ICE,
           [(r*.96,.007),(r*.81,.022)],cap=False)
    _round(m,point,GOLD if yellow else HEAD,[(r*.82,.021),(r*.57,.03)])


def _tip(m, point, r):
    _round(m,point,SILVER,[(r*.88,-.22),(r,-.066),(r,-.006),
                           (r*.958,0),(r*.82,0),(r*.78,-.023)],True,False)
    _round(m,point,BLACK,[(r*.8,-.028),(r*.8,-.022)],True)


def _stripes(m, profile, sections, bands):
    for a,b in zip(sections,sections[1:]):
        for s in SIDES:
            for xa,xb in bands:
                m.surface(BAND,[(s*x,profile(z)[1]+.005,z) for x,z in
                                [(xa,a),(xa,b),(xb,b),(xb,a)]],(0,1,0))


def _doors(m, x, rear, front, low, high):
    for s in SIDES:
        # Continue the seam around the low corners of the door return.
        yz = [(rear,high),(rear,low+.084),(rear+.02,low+.029),
              (rear+.078,low),(front-.062,low),(front-.012,low+.022),
              (front,low+.084),(front,high)]
        m.wire(PAINT+'*0.31',[(s*(x+.012),y,z) for z,y in yz],.005,4)
        m.block(BLACK,(s*(x+.006),high-.086,rear+.129),(.03,.056,.164),.014)
        m.block(STEEL,(s*(x+.019),high-.079,rear+.127),(.026,.027,.134),.012)


def _chrome_rail(m, z, y):
    # Rolled chrome blades wrapping around each corner, rubber lower insert.
    sign = 1 if z > 0 else -1
    stations = [(.887,-.267),(.899,-.163),(.884,-.091),(.842,-.045),
                (.747,-.014),(.427,0)]
    path = [(x,z+sign*d) for x,d in stations]
    path += [(-x,zz) for x,zz in path[::-1]]
    for material,dy,height,depth in [(SILVER,0,.048,.044),(RUBBER,-.049,.014,.034)]:
        rings = []
        for i,(x,zz) in enumerate(path):
            a,b = path[max(0,i-1)],path[min(len(path)-1,i+1)]
            dx,dz = b[0]-a[0],b[1]-a[1]
            n = math.hypot(dx,dz)
            rings.append([(x+dz*depth*k/n,y+dy+height*l,zz-dx*depth*k/n)
                          for k,l in [(-1,-1),(.69,-1),(1,-.6),(1,.53),
                                      (.69,1),(-.7,1),(-1,.68)]])
        m.add(kit.loft(rings),material)


def pony(parts):
    m,nose,tail,spoiler = (parts[k] for k in ('shell','nose','tail','roof'))
    shape = [(-2.30,.842,.953),(-2.23,.881,.98),(-1.86,.917,.995),
             (-1.35,.916,.99),(-.8,.9,.962),(.81,.9,.957),
             (1.4,.905,.935),(1.9,.893,.889),(2.20,.871,.858),(2.32,.817,.82)]
    profile = coachwork(m,shape,[(-1.35,.36),(1.4,.36)],.279,.062,
                        clearance=.034,flare=.076)
    greenhouse(m,(.566,-1.96,-.086,-.867,.932,1.356,.784,.607),
               [(.039,.402,.076,.626),(.432,.555,.698,.924)])
    rolling(parts,.36,.30,spokes=5,rim=.635)
    _doors(m,.90,-.488,.652,.307,.838)
    # Bonnet shaker in the centre of the twin stripes.
    bands = [(.091,.272),(.298,.318)]
    _stripes(m,profile,[.596,.81,1.4,1.9,2.2,2.29],bands)
    fairing(m,RUBBER,[(.887,.168,.938,.982),(1.12,.213,.919,1.045),
                     (1.452,.242,.912,1.078),(1.538,.219,.924,1.063)],.018)
    m.block(BLACK,(0,1.009,1.54),(.375,.076,.023),.012)
    for x in (-.091,.091):
        m.block(SLATE,(x,1.009,1.554),(.012,.065,.008))
    for s in SIDES:
        # Short louvres in the deep sail panels and quarter-panel brake ducts.
        for i in range(3):
            z = -1.014-.088*i
            height = .145-.016*i
            m.block(RUBBER,(s*.753,1.065,z),(.026,height,.042),.012,rz=s*.444)
        m.block(BLACK,(s*.918,.699,-.689),(.047,.162,.208),.022,ry=-s*.12)
        for i in (-1,0,1):
            m.block(PAINT,(s*.945,.698+i*.045,-.686),(.019,.014,.172),ry=-s*.12)
        for y,h in ((.346,.07),(.416,.016)):
            m.block(BAND,(s*.903,y,.027),(.017,h,1.757))
        m.block(STEEL,(s*.895,.281,.03),(.036,.028,1.805))
        m.block(AMBER,(s*.883,.60,2.102),(.029,.036,.118),.012)
        tail.block(RUBBER,(s*.807,.233,-1.803),(.249,.315,.027),rx=.10)
    # Recessed slatted grille and the outboard chrome headlamp surrounds.
    nose.block(STEEL,(0,.66,2.321),(1.587,.312,.035),.016)
    nose.block(BLACK,(0,.66,2.345),(1.514,.27,.029),.013)
    for i in range(-2,3):
        nose.block(SLATE,(0,.663+i*.044,2.363),(.956,.009,.011))
    for s in SIDES:
        _spot(nose,(s*.615,.660,2.385),.129,False)
        _spot(nose,(s*.303,.646,2.485),.115,True,.151)
        nose.block(AMBER,(s*.667,.38,2.334),(.15,.044,.032),.012)
    nose.block(SILVER,(0,.666,2.384),(.149,.075,.042),.019)
    nose.block(PAINT,(0,.666,2.406),(.113,.033,.015))
    _chrome_rail(nose,2.394,.478)
    nose.block(BLACK,(0,.364,2.33),(.903,.079,.031),.013)
    fairing(nose,RUBBER,[(1.96,.853,.239,.307),(2.21,.881,.223,.297),
                          (2.343,.752,.229,.297),(2.395,.488,.245,.29)],.012)
    # Integrated kick-up and three individually framed vertical lenses per side.
    fairing(spoiler,PAINT,[(-2.431,.776,1.01,1.075),(-2.381,.834,.963,1.078),
                           (-2.252,.842,.918,1.026),(-2.036,.75,.939,.978)],.021)
    _stripes(spoiler,lambda z:(0,1.026-(z+2.252)*.22),[-2.369,-2.252,-2.053],bands)
    tail.block(BLACK,(0,.753,-2.302),(1.562,.295,.049),.021)
    for s in SIDES:
        for x in (.355,.502,.649):
            tail.block(SILVER,(s*x,.751,-2.335),(.119,.24,.038),.017)
            tail.block(TAIL,(s*x,.751,-2.349),(.093,.217,.045),.02)
            tail.block('#ea4831',(s*x,.747,-2.372),(.045,.162,.008))
        for x in (.435,.545):
            _tip(tail,(s*x,.42,-2.43),.052)
    _chrome_rail(tail,-2.378,.548)
    registration(tail,.741,-2.351,'08')


# The longitudinal stations of the original Seiza, in metres. Each gives
# z, half width at the waist, sill and deck. Preserve the kick at the tail.
_SECTIONS = [(-2.15,.88,.40,.90),(-2,.96,.30,.96),(-1.2,1,.24,.98),
             (-.4,.86,.22,.82),(.5,.85,.22,.80),(1.2,.92,.22,.74),
             (1.75,.86,.24,.60),(1.95,.80,.26,.52)]


def _station(z):
    for a,b in zip(_SECTIONS,_SECTIONS[1:]):
        if z <= b[0]:
            t = (z-a[0])/(b[0]-a[0])
            return tuple(i+(j-i)*t for i,j in zip(a[1:],b[1:]))
    return _SECTIONS[-1][1:]


def _skin(z,f):
    w,low,high = _station(z)
    # Round the three breaks in the original tapered side section.
    shape = [(0,.93),(.035,.953),(.25,.983),(.40,.998),(.45,1),
             (.55,.995),(.62,.990),(.78,.973),(.85,.956),(.96,.90),(1,.86)]
    for (a,x),(b,u) in zip(shape,shape[1:]):
        if f <= b:
            return w*(x+(u-x)*(f-a)/(b-a)),low+(high-low)*f,z
    return w*.86,high,z


def _longtail_body(m):
    # One continuous shell. The colour breaks follow the changing sill
    # and shoulder and terminate exactly at each rolled wheel lip.
    rings = []
    def section(z,arch=None):
        w,low,high = _station(z)
        if arch:
            centre,r,track,angle,foot = arch
            co,si = math.cos(angle),math.sin(angle)
            inner,outer = r+.032,r*1.32
            def lip(x,d):
                zz = centre+d*co
                return (x,_station(zz)[1] if foot else r+d*si,zz)
            y = low if foot else r+outer*si
            high = max(high,y+.018)
            start = (y-low)/(high-low)
            edge = _skin(z,start)[0]
            side = [(.548,low,centre+inner*co),lip(.548,inner),
                    lip(track-.025,inner),lip(track-.006,inner+.004),
                    lip(track,inner+.014),lip(track-.001,outer-.023),
                    lip(track-.011,outer-.009),lip(edge+.007,outer-.002)]
        else:
            start = 0
            side = [(.548,low,z)]*2+[(w*.93,low,z)]*6
        for f in (0,.035,.25,.40,.45,.55,.62,.78,.85,.96,1):
            x,_,_ = _skin(z,max(start,f))
            side.append((x,low+(high-low)*max(start,f),z))
        deck = _station(z)[2]
        side += [(.80*w,high+.006,z),(.65*w,deck+.018,z),(.40*w,deck+.03,z)]
        rings.append(side+[(-x,y,z) for x,y,z in side[::-1]])
    samples = sorted({s[0] for s in _SECTIONS}|{-2.11,-1.94,-1.74,-.68,-.52,
                     -.28,.38,.61,.73,1.71,1.83,1.90})
    last = -math.inf
    for c,r,track in [(-1.22,.34,1.02),(1.22,.31,.96)]:
        outer = r*1.32
        for z in samples:
            if last < z < c-outer: section(z)
        section(c-outer,(c,r,track,math.pi,True))
        for i in range(33):
            a = math.pi*(1-i/32)
            section(c+outer*math.cos(a),(c,r,track,a,False))
        section(c+outer,(c,r,track,0,True))
        last = c+outer
    for z in samples:
        if z>last: section(z)

    # Collapse rows consumed by an opening into single boundary vertices.
    # Keep the dark wheel tubs separate from the exterior finish.
    verts,faces,mats = [],[],[]
    indices = {}
    def vertex(point):
        if point not in indices:
            indices[point] = len(verts)
            verts.append(point)
        return indices[point]
    count = len(rings[0])
    rows = [[vertex(p) for p in ring] for ring in rings]
    for a,b in zip(rows,rows[1:]):
        z = (verts[a[count//2]][2]+verts[b[count//2]][2])/2
        for j in range(count):
            k = (j+1)%count
            face = list(dict.fromkeys([a[j],a[k],b[k],b[j]]))
            if len(face)<3: continue
            col = min(j,count-2-j)
            stripe = -2 < z < 1.9 and col in (8,9,13)
            faces.append(face)
            mats.append(BLACK if col<2 else BAND if stripe else PAINT)
    for row in (rows[0][::-1],rows[-1]):
        faces.append(list(dict.fromkeys(row)))
        mats.append(PAINT)
    m.addfm(verts,faces,mats)


def _bridge(wing):
    # The original rectangular 1.86 m two-plane wing, on inboard uprights.
    for y,z,chord in ((1.34,-1.95,.42),(1.20,-1.90,.21)):
        foil = [(-.5,.012),(-.5,.046),(-.465,.049),(.415,.003),
                (.5,-.016),(.47,-.04),(.37,-.046),(-.34,.003)]
        wing.add(kit.loft([[(x,y+h,z+d*chord) for d,h in foil]
                          for x in (-.924,0,.924)]),PAINT)
    for s in SIDES:
        wing.block(RUBBER,(s*.93,1.28,-1.95),(.035,.30,.483),.014)
        wing.block(RUBBER,(s*.72,1.122,-1.93),(.056,.42,.231),.014)
        wing.block(SLATE,(s*.72,.979,-1.93),(.079,.035,.266),.014)


def longtail(parts):
    m,nose,tail,wing = (parts[k] for k in ('shell','nose','tail','roof'))
    _longtail_body(m)
    greenhouse(m,(.68,-1.30,.12,-.70,.796,1.192,.78,.60),
               [(.019,.529,.04,.506),(.57,.965,.594,.953)],
               rear_rise=0,compact_mirrors=True)
    rolling(parts,.33,.30,spokes=8,rim=.647)
    # Fit the door seam and handle to the waist above the pinstripe.
    for s in SIDES:
        path = [(-.485,.78),(-.485,.55),(-.485,.45),(-.485,.29),
                (-.461,.232),(-.422,.21),(.521,.21),(.565,.25),
                (.58,.31),(.58,.45),(.58,.55),(.58,.78)]
        m.wire(PAINT+'*0.32',[(s*(x+.004),y,z) for x,y,z in
                               (_skin(z,f) for z,f in path)],.004,5)
        x,y,z = _skin(-.338,.719)
        m.block(BLACK,(s*(x+.004),y,z),(.022,.041,.143),.012)
        m.block(STEEL,(s*(x+.017),y+.004,z),(.015,.018,.111))
        tail.block(RUBBER,(s*.9,.32,-1.74),(.30,.28,.04))
    # Retain the straight roof intake and flat rear engine cover.
    fairing(m,PAINT,[(-.85,.19,1.196,1.365),(-.814,.20,1.205,1.38),
                     (-.09,.20,1.22,1.38),(-.05,.195,1.22,1.372)],.018)
    m.block(BLACK,(0,1.309,-.043),(.34,.099,.031),.014)
    m.block(SLATE,(0,1.309,-.026),(.012,.089,.012))
    _bridge(wing)
    _stripes(m,lambda z:(0,_station(z)[2]+.03),[.70,1.2,1.38,1.55],[(.14,.26)])
    # The lamp pod stands proud of the falling bonnet. Keep the outside
    # corners and the lower driving lights low on either side of it.
    fairing(nose,PAINT,[(1.20,.34,.58,.718),(1.45,.55,.52,.77),
                         (1.75,.66,.45,.805),(1.92,.665,.41,.795),
                         (1.975,.63,.42,.775)],.067)
    for s in SIDES:
        for x in (.14,.42):
            _spot(nose,(s*x,.62,1.986),.093)
        nose.block(RUBBER,(s*.72,.36,1.953),(.155,.109,.048),.014)
        nose.block(HEAD,(s*.72,.36,1.978),(.13,.09,.019),.012)
    nose.block(RUBBER,(0,.339,1.951),(.92,.101,.02))
    for y in (.319,.355):
        nose.block(SLATE,(0,y,1.965),(.86,.009,.012))
    # Tucked, upswept rear valance with twin lamp boxes and central pipes.
    for s in SIDES:
        tail.block(BLACK,(s*.52,.70,-2.145),(.60,.28,.058),.016)
        for x in (.44,.70):
            centre = (s*x,.70,-2.17)
            _round(tail,centre,SLATE,[(.111,-.025),(.11,.011),(.102,.016)],True,False)
            _round(tail,centre,TAIL,[(.10,.012),(.092,.032),(.069,.039)],True)
            _round(tail,centre,AMBER if x>.6 else ICE,[(.031,.039),(.028,.043)],True)
        _tip(tail,(s*.12,.50,-2.325),.060)
    tail.block(BLACK,(0,.5,-2.151),(.6,.20,.043),.013)
    registration(tail,.708,-2.158,'05')
