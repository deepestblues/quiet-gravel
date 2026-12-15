"""Quiet Gravel rally fleet. Run from the repo root:
blender -b --factory-startup --python-exit-code 1 -P tools/rally_models.py [-- --blend /tmp/rally.blend]
Uses the scenery kit's frame (+Z nose, +Y up) and dkModel format. Mounts
are separate so steering, damage and paint still belong to the game.
"""
import sys, math, json
from pathlib import Path
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy, bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import blender_kit as kit

PAINT, BAND, GLASS, HUB, HEAD, TAIL = '@body', '@stripe', '@glass', '@hub', '@head', '@tail'
BLACK, RUBBER, SLATE, STEEL, SILVER = '#10141b', '#22252a', '#39434b', '#869198', '#d1d6d4'
AMBER, ICE, GOLD = '#ff8727', '#bfd5dc', '#ffd24d'
SIDES = (-1, 1)


class Part(kit.Mdl):
    def block(self, mat, p, size, bevel=0, rx=0, ry=0, rz=0):
        self.add(kit.box(*size, bevel if bevel >= .012 else 0), mat, kit.T(p, (rx, ry, rz)))

    def wire(self, mat, points, radius, n=6):
        self.add(kit.tube(points, radius, n), mat)

    def surface(self, mat, points, outward):
        # Single-sided panels. Tell the shared Blender triangulator to keep their winding.
        if '*' not in mat:
            mat += '*1'
        self.keep.add(mat)
        v = list(map(Vector, points))
        if (v[1]-v[0]).cross(v[2]-v[0]).dot(Vector(outward)) < 0:
            v.reverse()
        self.add((v, [list(range(len(v)))]), mat)

    def __init__(self, name):
        super().__init__(name)
        self.keep = set()


def mix(p, q, f):
    return Vector(p).lerp(Vector(q), f)


def section(z, w, low, high, bevel):
    a = [(w-bevel,low),(w,low+bevel),(w,high-bevel),(w-bevel,high)]
    return [(x,y,z) for x,y in a] + [(-x,y,z) for x,y in a[::-1]]


def fairing(m, mat, rows, bevel=.025):
    m.add(kit.loft([section(*r, bevel) for r in rows]), mat)


def coachwork(m, ends, axles, base, depth, clearance=.036, flare=.09,
              boxy=False, trim=None, deck=.50, bed=None, studs=False):
    """Loft the lower body through concentric wheel tubs. Axles run aft to fore."""
    axles = sorted(axles)
    def profile(z):
        if z <= ends[0][0]: return ends[0][1:]
        if z >= ends[-1][0]: return ends[-1][1:]
        for (a,x,y),(b,u,v) in zip(ends, ends[1:]):
            if z <= b:
                f = (z-a)/(b-a)
                return x+(u-x)*f, y+(v-y)*f
    # Lay concentric loops around each axle. Every layer of the flare follows
    # its own radius all the way to the sill, so the lip stays a constant gauge
    # at the sides as well as at the crown.
    rings = []
    def station(z, centre=None, angle=None, foot=False, r=0, bed_cut=False):
        x,h = profile(z)
        shoulder = h-.087
        if centre is None:
            side = [(.548,base,z),(.565,base,z),(x-.027,base,z),(x-.007,base+.008,z),
                    (x,base+.023,z),(x,base+.052,z),(x,base+.085,z),(x,base+.113,z),
                    (x,base+.128,z)]
        else:
            radius,outer = r+clearance,r+clearance+flare
            co,si = direction(angle)
            wheel_r=r
            def lip(r,d,absolute=False):
                zz = centre+r*co
                y = base if foot else wheel_r+r*si
                xx = d if absolute else profile(zz)[0] + depth*d
                return xx,y,zz
            side = [(.548,base,centre+radius*co),lip(radius,.565,True),
                    lip(radius,.78),lip(radius+.004,.96),lip(radius+.013,1),
                    lip(radius+.035,.99),lip(outer-.026,.52),lip(outer-.009,.17),
                    lip(outer,.085)]
        y0 = side[-1][1]
        a = max(0,1-abs(z-axles[-1][0])/.64) if not boxy else 0
        # Curved shoulder and a shallow flange where the bonnet meets it.
        shoulder = max(shoulder,y0+.008)
        h = max(h,shoulder+.042)
        side += [(x+.003,(y0+shoulder)*.5,z),(x,shoulder,z),
                 (x-.009,shoulder+(h-shoulder)*.45,z),
                 (x-.03,h-.018,z),(x-.063,h-.004+.009*a,z),
                 (x-.098,h+.005*a,z)]
        if bed and (z < bed[0] or bed_cut):
            side += [(bed[1],h,z),(bed[1],bed[2],z),(.45,bed[2],z)]
        elif bed:
            side += [(bed[1],h,z),(bed[1]-.007,h,z),(.45,h,z)]
        else:
            side.append((deck,h,z))
        rings.append(side+[(-xx,yy,zz) for xx,yy,zz in side[::-1]])
    def direction(theta):
        # Rounded rectangles for the Group A box flares. A small fillet
        # at each top corner keeps the highlights flowing into the side.
        co,si = math.cos(theta), math.sin(theta)
        if boxy:
            scale=(co**6+si**6)**(-1/6)
            return co*scale,si*scale*.965
        return co,si
    previous = -math.inf
    samples = set(row[0] for row in ends)
    if bed: samples.add(bed[0])
    for c,r in [*axles, (math.inf,0)]:
        radius,outer = r+clearance,r+clearance+flare
        gap = .045
        stop = c-outer-gap
        for z in sorted(samples):
            if previous < z < stop:
                if bed and z == bed[0]: station(z-.001,bed_cut=True)
                station(z)
        if not math.isfinite(c): break
        station(stop)
        station(c-outer,c,math.pi,True,r)
        steps=24
        for i in range(steps+1):
            theta = math.pi*(1-i/steps)
            station(c+outer*direction(theta)[0],c,theta,r=r)
        station(c+outer,c,0,True,r)
        previous=c+outer+gap
        station(previous)
        if studs:
            for sign in SIDES:
                for i in (2,6,12,18,22):
                    co,si=direction(math.pi*i/steps)
                    z = c+(radius+.025)*co
                    x = profile(z)[0]+depth
                    y = r+(radius+.025)*si
                    m.add(kit.cyl(.009,.008,.005,6),SLATE,kit.T((sign*x,y,z),(0,0,-sign*math.pi/2)))
    V,F = kit.loft(rings)
    K = len(rings[0])
    mats = []
    for i in range(len(F)-2):
        j = min(i%K, K-2-i%K)
        material = BLACK if j in (-1,0,1) else PAINT
        if trim and 2 <= j <= 7 and any(max(abs(rings[row][8][2]-c) for row in (i//K,i//K+1)) <= r+clearance+flare+.001 for c,r in axles):
            material = trim
        if bed and j>=15 and rings[i//K+1][0][2] <= bed[0]: material = RUBBER
        mats.append(material)
    m.addfm(V,F,mats+[PAINT,PAINT])
    return profile


def shell(m, estate):
    # Each sill folds inward to a real wheel tub. The outer lip blends
    # into a separate shoulder crease, leaving the middle of the door flat.
    axles = (1.42,-1.32) if estate else (1.35,-1.30)
    w = .88 if estate else .87
    ends = ([(-2.36,.823,.915),(-2.28,.869,.949),(-2.12,w,.959),
             (.78,w,.959),(1.9,.864,.905),(2.23,.851,.879),(2.30,.818,.845)] if estate else
            [(-2.2,.789,.91),(-2.13,.838,.963),(-1.82,.87,.994),(-1.25,w,.993),
             (-.7,w,.963),(.82,w,.933),(1.34,.87,.895),(1.76,.855,.847),
             (2.06,.789,.737),(2.15,.739,.663)])
    profile = coachwork(m,ends,[(z,.33) for z in axles],.25 if estate else .222,
                        .041 if estate else .075,.041 if estate else .034,
                        .077 if estate else .106,deck=.55,studs=not estate)
    # Separate rocker and belt stripes, clipped to the quarter panels.
    for s in SIDES:
        normal = (s,0,0)
        def panel(mat,z0,z1,y0,y1,h,x):
            m.surface(mat,[(s*x,y0,z0),(s*x,y1,z1),(s*x,y1+h,z1),(s*x,y0+h,z0)],normal)
        if estate:
            # The moulding follows the shoulder, clear of the arch lip at .755.
            ribbon = []
            for z in (-2.294,-2.12,-1.84,-1.71,-1.32,-.93,-.78,.86,1.03,1.42,1.81,1.96,2.206):
                x,deck = profile(z)
                y = min(.839,deck-.084)
                x += .012*min(1,max(0,(.55-min(abs(z-c) for c in axles))/.153))
                ribbon.append([(s*(x+dx),y+dy,z) for dx,dy in
                               [(-.017,-.035),(.016,-.035),(.021,-.027),(.021,.028),(.011,.035),(-.017,.035)]])
            m.add(kit.loft(ribbon),BAND)
            m.block(RUBBER,(s*.871,.261,.05),(.069,.068,1.92),.014)
        else:
            panel(BAND,-.83,.89,.307,.296,.023,w+.008)
            panel(BAND,-.83,.89,.353,.329,.03,w+.008)
            m.surface(BAND,[(s*.88,.38,-.83),(s*.88,.354,.52),(s*.88,.557,-.83)],normal)
            m.block(PAINT,(s*.879,.243,.025),(.115,.096,1.886),.019)
            m.block(BLACK,(s*.889,.198,.025),(.108,.026,1.91))
        # Door shut lines, recessed pulls and the side repeater.
        # Rounded shut lines turn into the rocker without crossing the arch.
        line = PAINT+'*0.27'
        for a,b in [(-.79,-.15),(-.15,.751)]:
            path=[(a,.834),(a,.397),(a+.012,.349),(a+.042,.317),
                  (a+.081,.309),(b-.071,.309),(b-.024,.319),(b,.366),(b,.834)]
            m.wire(line,[(s*(w+.007),y,z) for z,y in path],.005,5)
        for z in (-.652,-.022):
            m.block(BLACK,(s*(w+.009),.752,z),(.025,.048,.149),.012)
            m.block(STEEL if estate else PAINT,(s*(w+.022),.757,z),(.028,.027,.123),.012)
        m.block(AMBER,(s*(w+.012),.728,.853),(.025,.036,.071),.012)
    return profile


def cabin(m, estate):
    # A continuous roof, window rebates and painted pillars share the same
    # four corner lines. Gaskets and glass step inward from the outer skin.
    front, aft, rf, ra, belt, top, wb, wt = (
        (.79,-2.26,.30,-2.02,.936,1.441,.798,.681) if estate else
        (.84,-1.56,.245,-.946,.916,1.406,.771,.607))
    windows = ([(.024,.313,.029,.237),(.329,.587,.255,.558),(.604,.965,.58,.972)]
               if estate else [(.021,.394,.036,.362),(.413,.728,.391,.821),(.741,.917,.844,.963)])
    greenhouse(m,(front,aft,rf,ra,belt,top,wb,wt),windows,estate,flush_roof=not estate)


def greenhouse(m, dims, windows, estate=False, flush_roof=False, rear_rise=.049, compact_mirrors=False):
    front, aft, rf, ra, belt, top, wb, wt = dims
    def corner(s, back, upper):
        z = ((ra if back else rf) if upper else (aft if back else front))
        y = top if upper else belt + (rear_rise if back and not estate else 0)
        return Vector((s*(wt if upper else wb),y,z))
    def glazing(A,B,C,D,divs,out):
        # Corner order bottom left/right then top right/left in panel coordinates.
        n = Vector(out).normalized()
        def p(u,v,d=0):
            return mix(mix(A,B,u),mix(D,C,u),v) + n*d
        def strip(a,b,c,d):
            m.surface(PAINT,[a,b,c,d],n)
        lo,hi = .081,.948
        strip(A,B,p(1,lo),p(0,lo))
        strip(p(0,hi),p(1,hi),C,D)
        last = (0,0)
        for u,v,U,V in divs:
            strip(p(last[0],lo),p(u,lo),p(U,hi),p(last[1],hi))
            last=(v,V)
            verts = [p(u,lo),p(v,lo),p(V,hi),p(U,hi)]
            # Rounded aperture, flush gasket, then a shallow convex pane.
            # Match each corner in metres, including the tapered rear quarters.
            centre = sum(verts,Vector())/4
            corners = []
            for j,q in enumerate(verts):
                prev = verts[j-1]-q
                nxt = verts[(j+1)%4]-q
                r = min(.044 if estate else .084, prev.length*.36, nxt.length*.36)
                a,b = q+prev.normalized()*r, q+nxt.normalized()*r
                arc = [mix(mix(a,q,t),mix(q,b,t),t) for t in (0,.25,.5,.75,1)]
                for l,rgt in zip(arc,arc[1:]):
                    m.surface(PAINT,[q,l,rgt],n)
                corners.extend(arc)
            # A flat piece of safety glass. Project onto a single plane
            # through the frame so the reflections never break into wedges.
            plane = (verts[2]-verts[0]).cross(verts[3]-verts[1]).normalized()
            if plane.dot(n)<0: plane.negate()
            inset = []
            for q in corners:
                r = mix(q,centre,.063)
                inset.append(r-plane*((r-centre).dot(plane)+.006))
            for j in range(len(corners)):
                m.surface(BLACK,[corners[j-1],corners[j],inset[j],inset[j-1]],n)
            # Index the pane in order around the boundary for a shared normal.
            m.surface(GLASS,inset,plane)
        strip(p(last[0],lo),p(1,lo),p(1,hi),p(last[1],hi))
    for back in (False,True):
        glazing(corner(1,back,0),corner(-1,back,0),corner(-1,back,1),corner(1,back,1),
                [(.03,.97,.033,.967)],(0,.48,-1 if back else 1))
    for s in SIDES:
        glazing(corner(s,0,0),corner(s,1,0),corner(s,1,1),corner(s,0,1),windows,(s,.29,0))
        # Stalk, sculpted casing, and a silver inset facing aft.
        if compact_mirrors:
            x,z,size,edge,frame,glass = .88,front-.18,(.15,.10,.124),.027,.122,.107
        else:
            x,z,size,edge,frame,glass = wb+.15,front-.22,(.205,.124,.124),.035,.165,.145
        m.wire(RUBBER,[(s*(wb-.055),belt+.065,z+.031),(s*(x-.05),belt+.123,z)],.031)
        m.block(RUBBER if estate or compact_mirrors else PAINT,(s*x,belt+.13,z),size,edge,ry=-s*.18)
        m.block(BLACK,(s*(x+.014),belt+.13,z-.054),(frame,.095,.028),.012,ry=-s*.18)
        m.block(ICE,(s*(x+.016),belt+.13,z-.063),(glass,.076,.025),.012,ry=-s*.18)
    def roof(z,drop,inset):
        w = wt-inset
        points=[(w+.006,top-.018),(w+.013,top+.003),
                (w+.008,top+.022-drop*.35),(w-.016,top+.041-drop*.58),
                (w-.06,top+.056-drop*.8),(w-.169,top+.066-drop),
                (0,top+.07-drop)]
        return [(x,y,z) for x,y in points]+[(-x,y,z) for x,y in points[-2::-1]]
    if flush_roof:
        # A single sheet bounded by the four glazing headers. At the rear
        # and front the tangent follows the glass, then eases to horizontal.
        rise = .046
        rear_run = 2*rise*(ra-aft)/(top-belt-rear_rise)
        front_run = 2*rise*(front-rf)/(top-belt)
        zs = [ra+rear_run*i/6 for i in range(7)] + [(ra+rf)/2] + [
            rf-front_run*i/6 for i in range(6,-1,-1)]
        half = [(wt,0), (wt-.004,.39), (wt-.012,.64), (wt-.026,.82),
                (wt-.053,.924), (wt-.133,.966), (wt-.322,.993)]
        across = half + [(0,1)] + [(-x,f) for x,f in half[::-1]]
        vertices, faces = [], []
        for z in zs:
            t = min(1,(z-ra)/rear_run,(rf-z)/front_run)
            for x,f in across:
                vertices.append((x,top+rise*f*t*(2-t),z))
        count = len(across)
        for i in range(len(zs)-1):
            for j in range(count-1):
                k = i*count+j
                faces.append((k,k+1,k+1+count,k+count))
        m.keep.add(PAINT+'*1')
        m.add((vertices,faces), PAINT+'*1')
    else:
        m.add(kit.loft([roof(ra-.023,.05,.038),roof(ra-.009,.028,.007),
                        roof(ra+.038,.011,0),roof(ra+.23,0,0),
                        roof((ra+rf)/2,-.008,0),roof(rf-.23,0,0),
                        roof(rf-.045,.011,0),roof(rf+.009,.028,.007),
                        roof(rf+.023,.05,.038)]),PAINT)
    if not estate:
        # Fine rear-screen heating elements sit on the surface of the glass.
        for i in range(7):
            t = .19+i*.103
            z = aft+(ra-aft)*t
            y = belt+rear_rise+(top-belt-rear_rise)*t
            w = (wb+(wt-wb)*t)*.853
            m.wire('#313b45',[(-w,y,z),(w,y,z)],.0024,3)
    # Two wipers following the slope of the windscreen.
    slope = (front-rf)/(top-belt)
    for x in (-.31,.31):
        m.wire(RUBBER,[(x-.24,belt+.077,front-.077*slope+.01),
                       (x+.18,belt+.11,front-.11*slope+.01)],.009,4)


def rolling(parts,r,w,spokes=6,steel=False,rim=.69):
    m,brake=parts['wheel'],parts['brake']
    wheel(m,steel,brake,spokes,rim*.33)
    for part in (m,brake):
        for v in part.V:
            v.x*=w/(.24 if steel else .25)
            v.y*=r/.33
            v.z*=r/.33


def wheel(m, estate, brake, spokes=None, rim=None):
    # The rim lip, barrel and dished spoke faces share the axle but the
    # calliper belongs to the steering knuckle, outside the spinning group.
    half = .12 if estate else .125
    rim = rim or (.199 if estate else .23)
    def turn(mat, profile, count=32, caps=(False,False)):
        m.add(kit.lathe(profile,count,caps),mat,kit.T(r=(0,0,-math.pi/2)))
    turn('@tyre',[(.25,-half),(.309,-half+.01),(.328,-half+.035),(.33,half-.04),
                  (.326,half-.024),(.313,half-.006),(.281,half+.001),(rim,half-.004)],
         caps=(True,False))
    turn(BLACK,[(rim,.038),(rim,.047)],24,(True,True))
    turn('#555962',[(rim-.01,.052),(rim-.014,.114)])
    turn(HUB,[(rim+.002,half-.005),(rim,half+.004),(rim-.006,half+.008),
              (rim-.014,half+.007),(rim-.018,half-.002),(rim-.018,half-.022)])
    if brake is not None:
        turn(STEEL,[(rim-.041,.051),(rim-.044,.055)],24,(False,True))
        turn(SLATE,[(.085,.056),(.077,.063)],16,(False,True))
        brake.block('#b5301b' if not estate else SLATE,(.067,.012,-rim+.065),
                    (.04,.155,.065),.016)
    # Tapered cast spokes on the Meridian and vented steel wheels for the wagon.
    n = spokes or (10 if estate else 6)
    for i in range(n):
        def spoke(y,x,w):
            return [(x+a,y,b) for a,b in [(-.028,-w),(-.006,-w),(0,-w+.006),
                                            (0,w-.006),(-.006,w),(-.028,w)]]
        if estate:
            rows = [spoke(.105,.125,.03),spoke(.147,.119,.032),spoke(rim-.011,.106,.032)]
        else:
            rows = [spoke(.047,.106,.031),spoke(.091,.126,.023),
                    spoke(rim-.044,.132,.016),spoke(rim-.011,.119,.026)]
        m.add(kit.loft(rows),HUB,kit.T(r=(math.tau*i/n,0,0)))
    turn(HUB,[(.13 if estate else .079,.086),(.117 if estate else .066,.115),
              (.088 if estate else .061,.123)],16,(False,True))
    turn(SLATE,[(.033,.124),(.029,.136)],12,(False,True))
    turn(SILVER,[(.016,.136),(.014,.139)],10,(False,True))
    for i in range(5):
        a = math.tau*i/5
        m.add(kit.cyl(.009,.008,.009,6),BLACK,
              kit.T((.123,.047*math.cos(a),.047*math.sin(a)),(0,0,-math.pi/2)))


def lamps(m, estate):
    y,z,r = (.869,2.506,.113) if estate else (.775,2.306,.102)
    for x in ([-.465,-.155,.155,.465] if estate else [-.36,-.12,.12,.36]):
        def lens(mat, profile, caps=(False,False)):
            m.add(kit.lathe([(r*a,d) for a,d in profile],20,caps),
                  mat,kit.T((x,y,z),(math.pi/2,0,0)))
        lens(RUBBER,[(.68,-.153),(1.08,-.082),(1.08,-.014),(.99,0)],(True,False))
        lens(STEEL,[(.995,0),(.87,.005)])
        lens('#e69e31',[(.87,.005),(.74,.017)])
        lens(GOLD,[(.74,.017),(.48,.026)],(False,True))
        if estate:
            m.block(BLACK,(x,.724,2.423),(.054,.102,.056))
    if estate:
        m.block(RUBBER,(0,.683,2.407),(1.28,.051,.083),.015)
        for s in SIDES:
            m.wire(STEEL,[(s*.39,.495,2.402),(s*.39,.661,2.404)],.022)


def front(m, estate):
    if estate:
        fairing(m,RUBBER,[(1.96,.879,.342,.492),(2.30,.913,.332,.50),
                           (2.424,.868,.339,.503),(2.46,.831,.353,.472)])
        m.block(STEEL,(0,.472,2.447),(1.65,.014,.027))
        fairing(m,PAINT,[(1.97,.822,.250,.374),(2.345,.80,.242,.365)])
        m.block(BLACK,(0,.306,2.345),(.848,.077,.024),.011)
        m.block(STEEL,(0,.666,2.307),(.673,.304,.041),.015)
        m.block(BLACK,(0,.666,2.33),(.63,.262,.017))
        for i in range(-5,6):
            m.block(SLATE,(i*.052,.664,2.344),(.012,.253,.012))
        m.block(SILVER,(0,.665,2.354),(.038,.459,.019),rz=-1.027)
        m.block(SLATE,(0,.668,2.367),(.109,.088,.014))
        for s in SIDES:
            m.block(RUBBER,(s*.586,.662,2.301),(.49,.266,.059),.016)
            m.block(HEAD,(s*.55,.66,2.333),(.363,.206,.039),.014)
            m.block(ICE,(s*.55,.59,2.356),(.349,.048,.011))
            m.block(AMBER,(s*.789,.652,2.292),(.088,.192,.102),.015)
            m.block(SILVER,(s*.789,.715,2.348),(.073,.044,.016))
            m.block(RUBBER,(s*.669,.405,2.45),(.105,.194,.077),.012)
    else:
        # The pod rises from the bonnet. The main lamps sit either side of
        # the upper grille, above the deep cooling duct and tow eyes.
        fairing(m,PAINT,[(1.70,.324,.683,.852),(1.95,.52,.627,.913),
                         (2.171,.536,.634,.904),(2.218,.496,.641,.88)],.049)
        m.block(BLACK,(0,.766,2.214),(.964,.205,.043),.02)
        fairing(m,PAINT,[(1.76,.854,.22,.53),(2.079,.88,.22,.527),
                         (2.226,.754,.227,.528),(2.28,.562,.236,.514)],.042)
        fairing(m,RUBBER,[(1.79,.867,.182,.236),(2.122,.892,.18,.24),
                          (2.272,.745,.172,.244),(2.352,.549,.178,.231)],.013)
        m.block(BLACK,(0,.367,2.278),(1.013,.197,.044),.019)
        for i in range(3):
            m.block(SLATE,(0,.319+.047*i,2.305),(.882,.016,.014))
        for x in (-.327,0,.327):
            m.block(STEEL,(x,.368,2.31),(.015,.145,.013))
        m.block(BLACK,(0,.573,2.155),(.855,.114,.057),.014)
        m.block(SILVER,(0,.572,2.187),(.115,.044,.017))
        for s in SIDES:
            m.block(BLACK,(s*.592,.587,2.139),(.33,.143,.083),.021,ry=s*.173)
            m.block(HEAD,(s*.581,.589,2.18),(.245,.093,.033),.012,ry=s*.173)
            m.block(AMBER,(s*.726,.585,2.135),(.052,.09,.077),.009,ry=s*.173)
            m.block(BLACK,(s*.671,.372,2.25),(.209,.135,.042),.019,ry=s*.46)
            m.block(BAND,(s*.554,.293,2.293),(.058,.035,.128),.008)
    lamps(m,estate)


def rear(m, estate):
    if estate:
        fairing(m,RUBBER,[(-2.513,.83,.352,.509),(-2.475,.899,.335,.52),
                          (-2.33,.908,.332,.52),(-2.04,.878,.336,.509)])
        m.block(STEEL,(0,.476,-2.51),(1.66,.017,.018))
        for s in SIDES:
            m.block(BLACK,(s*.713,.706,-2.367),(.211,.389,.059),.018)
            for y,h,c in [(.58,.095,TAIL),(.679,.066,ICE),(.76,.068,AMBER),(.841,.068,TAIL)]:
                m.block(c,(s*.716,y,-2.402),(.176,h,.033),.009)
            m.block(RUBBER,(s*.662,.434,-2.509),(.093,.204,.047),.012)
            m.block(SILVER,(s*.436,.861,-2.372),(.214,.031,.027))
        m.block(RUBBER,(0,.8,-2.377),(.45,.056,.048),.011)
        m.wire(BLACK,[(-.48,.999,-2.254),(.05,1.055,-2.242),(.176,.97,-2.27)],.012)
        m.block(TAIL,(0,1.406,-2.06),(.33,.028,.041))
    else:
        fairing(m,PAINT,[(-2.294,.66,.301,.548),(-2.28,.753,.273,.555),
                         (-2.228,.834,.242,.577),(-2.152,.875,.216,.576),
                         (-1.998,.884,.206,.541),(-1.792,.872,.222,.514)],.062)
        fairing(m,RUBBER,[(-2.318,.514,.194,.303),(-2.273,.652,.183,.325),
                          (-1.834,.681,.19,.284)],.028)
        # The dark lamp recess wraps around the sides with separate lens sections.
        m.block(BLACK,(0,.734,-2.204),(1.54,.224,.058),.027)
        for s in SIDES:
            m.block(TAIL,(s*.542,.739,-2.224),(.413,.179,.069),.031)
            m.block(AMBER,(s*.668,.766,-2.252),(.124,.061,.032),.014)
            m.block(ICE,(s*.435,.766,-2.252),(.131,.061,.032),.014)
            m.block('#ed4e2f',(s*.546,.691,-2.256),(.35,.03,.012))
            m.block(SILVER,(s*.477,.88,-2.206),(.148,.018,.016))
            m.block('#b52c25',(s*.674,.391,-2.293),(.132,.036,.022),.011)
            m.add(kit.loft([section(-2.35,.011,.172,.299,.004),
                            section(-2.171,.011,.163,.291,.004),
                            section(-1.998,.011,.202,.264,.004)]),
                  RUBBER,kit.T((s*.301,0,0)))
        m.block(RUBBER,(0,.584,-2.226),(1.442,.014,.053))
        m.block(SILVER,(0,.77,-2.239),(.13,.032,.017))
        m.block(BLACK,(0,.227,-2.274),(.022,.141,.147))
    y,z,r = (.30,-2.52,.056) if estate else (.4,-2.36,.088)
    m.add(kit.lathe([(r*.84,-.27),(r,-.058),(r,0),(.83*r,0)],12,(False,False)),
          STEEL,kit.T((.5,y,z),(-math.pi/2,0,0)))
    m.add(kit.cyl(.83*r,.83*r,.011,12),BLACK,kit.T((.5,y,z+.015),(-math.pi/2,0,0)))
    y,z = (.657,-2.385) if estate else (.425,-2.304)
    registration(m,y,z,'45' if estate else '04')


def registration(m,y,z,number):
    m.block(BLACK,(0,y,z),(.553,.166,.042),.018)
    m.block('#dfd8c1',(0,y,z-.02),(.47,.111,.015))
    # Short model-specific plate, facing aft. Letter strokes share the trim batch.
    m.block('#33588d',(.207,y,z-.03),(.037,.106,.01))
    glyphs = {
        'Q': [[(.5,0),(.12,0),(0,.14),(0,.86),(.12,1),(.63,1),(.75,.86),
               (.75,.14),(.63,0),(.5,0)],[(.47,.28),(.86,-.08)]],
        'G': [[(.69,.81),(.58,1),(.15,1),(0,.82),(0,.18),(.12,0),(.69,0),(.69,.46),(.34,.46)]],
        '0': [[(.15,0),(0,.15),(0,.85),(.15,1),(.56,1),(.7,.85),(.7,.15),(.56,0),(.15,0)]],
        '1': [[(0,.72),(.36,1),(.36,0)],[(.07,0),(.65,0)]],
        '6': [[(.66,.92),(.57,1),(.17,1),(0,.8),(0,.15),(.15,0),(.54,0),(.69,.15),(.69,.43),(.55,.55),(0,.55)]],
        '8': [[(.12,.5),(0,.65),(0,.87),(.13,1),(.57,1),(.7,.87),(.7,.65),(.57,.5),(.12,.5),(0,.35),(0,.13),(.13,0),(.57,0),(.7,.13),(.7,.35),(.57,.5)]],
        '4': [[(.56,0),(.56,1),(0,.29),(.76,.29)]],
        '5': [[(.69,1),(0,1),(0,.56),(.58,.56),(.7,.42),(.7,.12),(.58,0),(0,0)]]}
    for j,ch in enumerate('QG'+number):
        x0 = .132-.069*j-(.041 if j>1 else 0)
        for path in glyphs[ch]:
            for (a,b),(c,d) in zip(path,path[1:]):
                x1,y1,x2,y2 = x0-a*.065,y+(b-.5)*.067,x0-c*.065,y+(d-.5)*.067
                dx,dy = x2-x1,y2-y1
                length = math.hypot(dx,dy)
                dx,dy = .005*dx/length,.005*dy/length
                m.surface(BLACK,[(x,y0,z-.031) for x,y0 in [
                    (x1-dx+dy,y1-dy-dx),(x1-dx-dy,y1-dy+dx),
                    (x2+dx-dy,y2+dy+dx),(x2+dx+dy,y2+dy-dx)]],(0,0,-1))


def aero(m):
    # Restore the first wing's swept blade, separate end plates and dark
    # inboard posts. Only the vertical span of each support changes.
    foot = .984
    top = foot + .50*.60
    def chord(x):
        z = -2.019+.035*abs(x)/.76
        return [(x,top+h,z+d) for h,d in [(.024,-.174),(.055,-.173),(.013,.104),
                                           (-.009,.154),(-.036,.133),(-.034,.035)]]
    m.add(kit.loft([chord(x) for x in (-.742,0,.742)]),PAINT)
    for s in SIDES:
        def fin(x):
            return [(s*x,top+h,z) for h,z in [(-.10,-2.157),(.055,-2.195),(.076,-2.14),
                                               (.009,-1.792),(-.072,-1.805)]]
        m.add(kit.loft([fin(.723),fin(.764)]),PAINT)
        def post(y,z):
            return [(s*.55+x,y,z+d) for x,d in [
                    (-.025,-.086),(-.018,-.0935),(.018,-.0935),(.025,-.086),
                    (.025,.086),(.018,.0935),(-.018,.0935),(-.025,.086)]]
        m.add(kit.loft([post(foot,-1.93),post(top,-1.995)]),RUBBER)
        m.block(PAINT,(s*.55,.994,-1.93),(.085,.043,.226),.014)
    m.block(TAIL,(0,top+.038,-2.195),(.495,.024,.013))


def rack(m, wheel):
    for s in SIDES:
        for z in (-1.746,-.166):
            m.block(RUBBER,(s*.56,1.508,z),(.094,.109,.145),.019)
        m.block(SLATE,(s*.59,1.588,-.945),(.048,.071,1.96),.013)
        m.block(RUBBER,(s*.598,1.623,-.945),(.054,.03,2.01),.012)
    for z in (-1.798,-1.383,-.975,-.582,-.108):
        m.block(RUBBER,(0,1.572,z),(1.245,.044,.058))
    m.addfm(wheel.V,wheel.F,[wheel.pal[i] for i in wheel.FM],
            kit.T((0,1.704,-1.229),(0,0,math.pi/2)))
    # Webbing over the spare anchored to the crossbars.
    for x in (-.207,.207):
        p = [(1.585,-1.798),(1.836,-1.45),(1.839,-1.009),(1.585,-.582)]
        m.add(kit.loft([[(x+a,y+b,z) for a,b in [(-.024,0),(.024,0),(.024,.012),(-.024,.012)]]
                        for y,z in p]),'#9e6743')
        m.block(STEEL,(x,1.85,-1.18),(.064,.018,.068))


def bonnet(m, profile, estate):
    def stripe(z0,z1,x0,x1):
        zs = [z0,1.9 if estate else 1.55,z1]
        for a,b in zip(zs,zs[1:]):
            m.surface(BAND,[(x,profile(z)[1]+.005,z) for x,z in
                            [(x0,a),(x0,b),(x1,b),(x1,a)]],(0,1,0))
    if estate:
        stripe(.816,2.228,-.239,.239)
        for s in SIDES:
            stripe(.816,2.228,s*.268,s*.287)
    else:
        stripe(1.374,1.722,-.399,.399)
        fairing(m,PAINT,[(.832,.258,.899,.947),(1.216,.346,.851,1.028),
                         (1.343,.31,.858,1.011)],.024)
        m.block(BLACK,(0,.963,1.342),(.539,.076,.027),.012)
        for x in (-.131,.131):
            m.block(SLATE,(x,.96,1.36),(.014,.064,.013))
        for s in SIDES:
            for z in (.986,1.081,1.176):
                m.block(RUBBER,(s*.486,profile(z)[1]+.005,z),(.148,.014,.047),rx=.08)
    for s in SIDES:
        for a,b in zip((.87,1.34,1.76),(1.34,1.76,1.94)):
            m.wire(PAINT+'*0.58',[(s*.578,profile(z)[1],z) for z in (a,b)],.005,4)


def assemble(name):
    estate = name == 'fjord'
    parts = {k:Part(name+'_'+k) for k in ('shell','nose','tail','roof','wheel','brake')}
    if name in builders:
        builders[name](parts)
        return parts
    m = parts['shell']
    profile = shell(m,estate)
    cabin(m,estate)
    bonnet(m,profile,estate)
    front(parts['nose'], estate)
    rear(parts['tail'], estate)
    wheel(parts['wheel'], estate, parts['brake'])
    roof = parts['roof']
    if estate:
        rack(roof,parts['wheel'])
    else:
        aero(roof)
        fairing(m,PAINT,[(-.204,.128,1.443,1.462),(.094,.174,1.426,1.523),
                         (.148,.173,1.414,1.513)],.009)
        m.block(RUBBER,(0,1.479,.149),(.286,.044,.019))
    for s in SIDES:
        parts['tail'].block(RUBBER,(s*.751,.225,-1.725 if estate else -1.704),
                            (.227,.282,.024),rx=.09)
    return parts


# Deterministic short-range vertex AO from Blender's BVH. Use the same
# 0..0.78 input range as the scenery exporter, without requiring a GPU.
def export_car(name, output):
    parts = assemble(name)
    objs = {k:kit.to_object(m) for k,m in parts.items()}
    for o in objs.values():
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bm.normal_update()
        creases = [e for e in bm.edges if e.is_manifold and
                   (e.calc_face_angle() > math.radians(53) or
                    e.link_faces[0].material_index != e.link_faces[1].material_index)]
        bmesh.ops.split_edges(bm,edges=creases)
        for f in bm.faces: f.smooth = True
        bm.to_mesh(o.data)
        bm.free()
        o.data.update()
    vertices, polys = [], []
    # Wheels are exported in local space, not at the centre of the cabin.
    for key,o in objs.items():
        if key in ('wheel','brake'): continue
        start = len(vertices)
        vertices.extend(v.co.copy() for v in o.data.vertices)
        polys.extend([[i+start for i in p.vertices] for p in o.data.polygons])
    tree = BVHTree.FromPolygons(vertices,polys,all_triangles=True)
    rays = []
    for i in range(64):
        z = (i+.5)/32-1
        r, phi = math.sqrt(1-z*z), i*2.399963
        rays.append(Vector((r*math.cos(phi),r*math.sin(phi),z)))
    def ambient(v):
        total = weight = 0
        for ray in rays:
            w = v.normal.dot(ray)
            if w <= 0: continue
            dist = tree.ray_cast(v.co+v.normal*.004,ray,.22)[3]
            if dist is not None: total += w*(1-dist/.22)
            weight += w
        return .78*(1-min(1,total*1.45/max(weight,.001)))
    for key,o in objs.items():
        # Broad exterior panels share few vertices. A seam or moulding
        # occluding one of those vertices must not darken the whole door.
        ao = [.78]*len(o.data.vertices)
        if key not in ('wheel','brake'):
            shaded=set()
            for f in o.data.polygons:
                if parts[key].pal[f.material_index].split('*')[0] in (PAINT,GLASS,BAND): continue
                shaded.update(f.vertices)
            for vi in shaded: ao[vi] = ambient(o.data.vertices[vi])
        data,n = kit.export(parts[key],o,ao)
        output[o.name] = data
        print(o.name,n,'triangles')
    return objs


def layout(objs, car, index):
    label,paint,band,hub,x,zf,zr,r = car
    offset = Vector(((index%4-1.5)*2.93,(index//4-.5)*6.08,0))
    palette = {'@tyre':'#2a2928', '@body':paint, '@stripe':band, '@hub':hub,
               '@head':'#fff4da','@tail':'#b42d21','@glass':'#151e2a'}
    group = bpy.data.collections.new(label)
    bpy.context.scene.collection.children.link(group)
    for key,o in objs.items():
        group.objects.link(o)
        bpy.context.scene.collection.objects.unlink(o)
        for i,old in enumerate(o.data.materials):
            spec,_,tone = old.name.partition('*')
            color = palette.get(spec,spec)
            name = group.name+' '+old.name
            mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
            mat.diffuse_color = [((int(color[j:j+2],16)/255)**2.2)*float(tone or 1)
                                 for j in (1,3,5)] + [1]
            o.data.materials[i] = mat
        o.location = offset
    for w in [objs['wheel'],objs['brake']]:
        place_axles(w,offset,x,zf,zr,r,group)


def place_axles(w,offset,x,zf,zr,r,group):
    for s in SIDES:
        for z in (zf,zr):
            other = w.copy()
            group.objects.link(other)
            if w.name.startswith('longtail_'):
                # Match the original staggered running gear in the game.
                track,radius,width = (.82,.31,.26) if z==zf else (.86,.34,.34)
                other.scale = (s*width/.30,radius/.33,radius/.33)
            else:
                track,radius = x,r
                other.scale.x = s
            other.location = offset + Vector((s*track,-z,radius))
    bpy.data.objects.remove(w,do_unlink=True)


# The wheel locations here affect the inspection scene only. In game
# the wheel pivots and livery palette always come from d3_cars.js.
CARS = {
    'saloon': ('Meridian R4','#24427c','#d9b54a','#d9b54a',.8,1.35,-1.3,.33),
    'fjord': ('Fjord 245','#d8662c','#26262a','#d8d2c4',.77,1.42,-1.32,.33),
    'boxer': ('Cuneo HF','#3d6b52','#efe6d2','#d8d2c4',.84,1.38,-1.35,.35),
    'longtail': ('Seiza 555','#8d949b','#b8322c','#d8d2c4',.84,1.22,-1.22,.33),
    'pony': ('Taurus V8','#7d2f2a','#e9dfc9','#bdb7aa',.83,1.4,-1.35,.36),
    'scatola': ('Piuma 600','#e3b23c','#2a2824','#efe6d2',.72,1.02,-1.02,.29),
    'mesa': ('Mesa 66','#e6dfcd','#d0562c','#c8c4b8',.83,1.35,-1.45,.44)
}

if __name__ == '__main__':
    sys.modules['rally_models'] = sys.modules[__name__]
    from rally_classics import boxer, scatola
    from rally_coupes import longtail, pony
    from rally_mesa import mesa
    builders = {fn.__name__:fn for fn in (boxer,scatola,longtail,pony,mesa)}
    bpy.ops.wm.read_factory_settings(use_empty=True)
    models = {}
    for i,(name,car) in enumerate(CARS.items()):
        layout(export_car(name,models),car,i)
    if '--blend' in kit.ARGS:
        for area in bpy.context.screen.areas:
            if area.type == 'VIEW_3D':
                area.spaces.active.shading.color_type = 'MATERIAL'
                area.spaces.active.overlay.show_overlays = False
                area.spaces.active.region_3d.view_distance = 19
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(kit.ARGS[kit.ARGS.index('--blend')+1]).resolve()),compress=True)
    target = Path(kit.ROOT)/'src/d3b_bodies.js'
    marker = '// Generated by tools/rally_models.py (end of file).'
    code = target.read_text().split(marker)[0].rstrip()
    rows = ['  '+key+': '+json.dumps(data,separators=(',',':'))+',' for key,data in models.items()]
    target.write_text(code+'\n\n'+marker+'\nconst RALLY_MESHES = { indexed: true, raw: {\n'+'\n'.join(rows)+'\n}, got: {} };\n')
