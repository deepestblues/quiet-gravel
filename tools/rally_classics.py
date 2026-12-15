"""The Cuneo HF touring saloon and the Piuma 600 supermini."""
from rally_models import *


def _lamps(m, pitch, y, z, radius):
    # Four auxiliary lamps on a common bracket. A raised lip surrounds
    # each yellow lens, so the front still has depth in a head-on view.
    m.block(RUBBER, (0,y-radius-.023,z-.085), (pitch*3.9,.042,.145), .013)
    for i in (-1.5,-.5,.5,1.5):
        x = i*pitch
        transform = kit.T((x,y,z),(math.pi/2,0,0))
        for mat,profile,caps in [
                (RUBBER,[(.64,-.157),(1.06,-.086),(1.06,-.014),(.99,0)],(True,False)),
                (STEEL,[(.99,0),(.91,.006)],(False,False)),
                ('#d99326',[(.91,.006),(.79,.014)],(False,False)),
                (GOLD,[(.79,.014),(.52,.022)],(False,True))]:
            m.add(kit.lathe([(radius*r,d) for r,d in profile],18,caps),mat,transform)
        m.block(BLACK,(x,y-radius,z-.075),(.049,.055,.063))


def _pipe(m,x,y,z,r):
    end = kit.T((x,y,z),(-math.pi/2,0,0))
    m.add(kit.lathe([(r*.8,-.225),(r,-.095),(r,-.004),(.94*r,0),
                     (.80*r,0),(.77*r,-.025)],16,(False,False)),STEEL,end)
    m.add(kit.cyl(r*.81,r*.81,.008,16,y0=-.031),BLACK,end)


def _bonnet(m,profile,stations,halfwidth,rules):
    for a,b in zip(stations,stations[1:]):
        for lo,hi in [(-halfwidth,halfwidth)]+rules:
            m.surface(BAND,[(x,profile(z)[1]+.005,z)
                            for x,z in ((lo,a),(lo,b),(hi,b),(hi,a))],(0,1,0))


def _doors(m,w,half,handle,low,high,band,wide,length,side_trim):
    for s in SIDES:
        # Carry the stripe right to the flare, under the door number.
        for y,h in ((band,wide),(band+wide+.021,.018)):
            m.surface(BAND,[(s*(w+.006),y0,z) for y0,z in
                            ((y,-length),(y,length),(y+h,length),(y+h,-length))],(s,0,0))
        back,front = -half+.03,half+.03
        path = [(back,high),(back,low+.089),(back+.01,low+.045),
                (back+.041,low+.012),(back+.082,low),
                (front-.056,low),(front-.016,low+.016),(front,low+.062),(front,high)]
        m.wire(PAINT+'*0.25',[(s*(w+.009),y,z) for z,y in path],.005,5)
        m.block(BLACK,(s*(w+.012),handle,back+.115),(.026,.042,.148),.012)
        m.block(side_trim,(s*(w+.026),handle+.006,back+.115),(.022,.021,.117))


def _hoop(m):
    # Flat span with a narrow return at the trailing edge and broad,
    # backward-swept feet on the deck, like the original box-wing.
    def blade(x):
        z = -2.035+.029*(x/.81)**2
        return [(x,1.258+h,z+d) for h,d in
                [(.022,-.196),(.052,-.19),(.055,-.166),(.034,-.137),
                 (.004,.141),(-.008,.17),(-.026,.165),(-.036,.11),(-.015,-.126)]]
    m.add(kit.loft([blade(x) for x in (-.818,-.56,0,.56,.818)]),PAINT)
    for s in SIDES:
        def post(x,y,z,t,d):
            return [(s*(x+a),y,z+b) for a,b in
                    [(-t,-d+.016),(-t*.6,-d),(t*.6,-d),(t,-d+.016),
                     (t,d-.016),(t*.6,d),(-t*.6,d),(-t,d-.016)]]
        m.add(kit.loft([post(.656,.96,-1.959,.061,.145),post(.656,1.015,-1.963,.051,.141),
                        post(.66,1.05,-1.97,.029,.096),post(.676,1.196,-2.038,.029,.092),
                        post(.681,1.236,-2.04,.049,.135),post(.681,1.261,-2.04,.058,.15)]),PAINT)
        def wall(x):
            return [(s*x,y,z) for y,z in [(1.168,-2.176),(1.297,-2.219),(1.334,-2.185),
                                           (1.276,-1.847),(1.222,-1.817),(1.19,-1.85)]]
        m.add(kit.loft([wall(.797),wall(.829)]),PAINT)
    m.block(TAIL,(0,1.284,-2.23),(.424,.022,.019))


def boxer(parts):
    m,n,t = parts['shell'],parts['nose'],parts['tail']
    ends = [(-2.2,.824,.933),(-2.153,.872,.98),(-2.048,.89,.995),
            (-1.26,.89,.995),(.74,.89,.972),(1.75,.879,.892),
            (2.077,.861,.858),(2.173,.842,.828),(2.2,.795,.803)]
    profile = coachwork(m,ends,[(-1.35,.35),(1.38,.35)],.227,.137,
                        clearance=.039,flare=.103,boxy=True,deck=.57)
    greenhouse(m,(.737,-1.55,.146,-1,.951,1.404,.792,.662),
               [(.026,.509,.04,.545),(.545,.911,.601,.926)],estate=True)
    rolling(parts,.35,.32,spokes=10,rim=.67)
    _doors(m,.89,.585,.791,.323,.867,.574,.062,.808,STEEL)
    _bonnet(m,profile,[.768,1.75,2.077],.279,[(-.311,-.299),(.299,.311)])
    # Raised centre pressing, hot-air exits and two pinned bonnet catches.
    fairing(m,PAINT,[(.829,.275,.943,.983),(.955,.327,.914,1.006),
                     (1.197,.331,.893,.995),(1.359,.306,.89,.942)],.014)
    for s in SIDES:
        for z in (.94,1.009,1.078,1.147):
            m.block(BLACK,(s*.443,profile(z)[1]+.003,z),(.133,.014,.037),rx=.079)
        m.add(kit.cyl(.024,.024,.01,10),SILVER,kit.T((s*.518,profile(1.91)[1],1.91)))
        m.block(RUBBER,(s*.938,.194,.015),(.102,.054,1.76),.016)
        m.block(PAINT,(s*.921,.266,.015),(.134,.103,1.754),.023)
        m.block(AMBER,(s*.898,.751,.732),(.023,.045,.099))
        t.block(RUBBER,(s*.844,.213,-1.786),(.286,.274,.025),rx=.077)
    # Full width lamp band, double radiator opening, four rally lights.
    n.block(BLACK,(0,.645,2.194),(1.592,.249,.071),.023)
    for i in (-1,0,1):
        n.block(SLATE,(0,.653+i*.044,2.236),(.78,.014,.018))
    n.block(SILVER,(0,.655,2.25),(.034,.176,.016))
    for s in SIDES:
        n.block(HEAD,(s*.553,.65,2.233),(.305,.17,.046),.02)
        n.block(ICE,(s*.553,.597,2.255),(.276,.035,.015))
        n.block(AMBER,(s*.747,.649,2.218),(.065,.148,.058),.015)
    _lamps(n,.274,.662,2.378,.113)
    fairing(n,PAINT,[(1.873,.923,.19,.448),(2.045,.952,.164,.482),
                     (2.239,.908,.171,.473),(2.328,.768,.179,.426)],.042)
    fairing(n,RUBBER,[(1.898,.94,.146,.195),(2.178,.957,.131,.191),
                      (2.302,.871,.124,.19),(2.399,.709,.127,.172)],.012)
    n.block(BLACK,(0,.303,2.324),(1.114,.158,.033),.016)
    for i in (-1,0,1):
        n.block(SLATE,(0,.295+i*.036,2.344),(.999,.01,.013))
    for s in SIDES:
        n.block(BLACK,(s*.689,.3,2.322),(.169,.126,.037),.014,ry=s*.189)
        n.block(BAND,(s*.656,.308,2.344),(.058,.033,.021))
    # Squared boot, segmented lamps and the paired rolled exhaust tips.
    _hoop(parts['roof'])
    t.block(BLACK,(0,.726,-2.202),(1.645,.233,.058),.023)
    for s in SIDES:
        t.block(TAIL,(s*.574,.732,-2.227),(.427,.176,.047),.017)
        t.block(AMBER,(s*.707,.765,-2.251),(.124,.062,.014))
        t.block(ICE,(s*.419,.765,-2.251),(.088,.062,.014))
        t.block('#e3462a',(s*.571,.692,-2.251),(.373,.027,.014))
        t.block(SILVER,(s*.541,.879,-2.206),(.166,.023,.017))
    registration(t,.726,-2.239,'01')
    fairing(t,PAINT,[(-2.298,.777,.312,.511),(-2.242,.892,.249,.529),
                     (-2.084,.926,.218,.501),(-1.845,.91,.23,.463)],.038)
    fairing(t,RUBBER,[(-2.287,.728,.202,.313),(-2.208,.845,.181,.317),
                      (-1.89,.88,.196,.289)],.03)
    for x in (.5,.62):
        _pipe(t,x,.28,-2.4,.052)


def scatola(parts):
    m,n,t = parts['shell'],parts['nose'],parts['tail']
    ends = [(-1.65,.73,.877),(-1.604,.772,.917),(-1.524,.787,.936),
            (.5,.787,.925),(.724,.787,.902),(1.469,.767,.837),
            (1.604,.759,.816),(1.65,.716,.781)]
    profile = coachwork(m,ends,[(-1.02,.29),(1.02,.29)],.242,.086,
                        clearance=.031,flare=.071,trim=RUBBER,deck=.584)
    greenhouse(m,(.724,-1.527,.25,-.989,.894,1.36,.697,.594),
               [(.027,.51,.039,.552),(.548,.946,.612,.936)],estate=True)
    rolling(parts,.29,.25,spokes=8,rim=.626)
    _doors(m,.787,.477,.766,.318,.818,.38,.061,.579,SILVER)
    _bonnet(m,profile,[.755,1.469,1.593],.536,[(-.575,-.558),(.558,.575)])
    for s in SIDES:
        m.block(RUBBER,(s*.792,.263,0),(.067,.067,1.259),.016)
        t.block(RUBBER,(s*.715,.183,-1.398),(.231,.243,.026),rx=.086)
        # Short row of vents behind the quarter light.
        for z in (-1.294,-1.245,-1.196):
            m.block(SLATE,(s*.787,.771,z),(.018,.089,.021),rx=-.26)
        m.add(kit.cyl(.021,.021,.011,10),SILVER,kit.T((s*.467,profile(1.449)[1]+.004,1.449)))
    # Black crinkle-finish grille and paired chrome-edged square headlamps.
    n.block(RUBBER,(0,.613,1.647),(1.412,.235,.067),.022)
    for i in range(-2,3):
        n.block(SLATE,(0,.608+i*.032,1.681),(.682,.012,.018))
    for s in SIDES:
        n.block(SILVER,(s*.501,.612,1.676),(.304,.197,.04),.018)
        n.block(HEAD,(s*.501,.612,1.695),(.273,.169,.029),.014)
        n.block(ICE,(s*.501,.568,1.709),(.248,.036,.011))
        n.block(AMBER,(s*.694,.612,1.651),(.056,.159,.097),.013)
    _lamps(n,.228,.762,1.828,.095)
    fairing(n,RUBBER,[(1.433,.787,.315,.455),(1.582,.809,.312,.467),
                      (1.708,.787,.301,.461),(1.772,.706,.309,.449)],.03)
    n.block(STEEL,(0,.421,1.767),(1.41,.016,.018))
    fairing(n,BAND,[(1.427,.736,.207,.331),(1.664,.755,.194,.344),
                    (1.743,.678,.199,.312)],.022)
    n.block(BLACK,(0,.256,1.743),(.788,.075,.024))
    for s in SIDES:
        n.block(RUBBER,(s*.552,.393,1.765),(.087,.174,.058),.019)
    # Short kick-up over the rear hatch, with a single sweep wiper.
    fairing(parts['roof'],BAND,[(-1.239,.633,1.456,1.486),(-1.194,.663,1.438,1.477),
                                (-1.011,.614,1.39,1.452),(-.906,.575,1.383,1.435)],.012)
    t.wire(RUBBER,[(-.38,1.011,-1.414),(.176,1.058,-1.359),(.214,.936,-1.497)],.011)
    t.block(RUBBER,(0,.816,-1.66),(.338,.047,.039),.013)
    t.block(STEEL,(0,.821,-1.683),(.21,.015,.016))
    for s in SIDES:
        t.block(BLACK,(s*.582,.657,-1.653),(.272,.258,.052),.017)
        t.block(TAIL,(s*.582,.615,-1.676),(.232,.123,.043),.015)
        t.block(AMBER,(s*.582,.718,-1.674),(.233,.061,.04),.012)
        t.block(ICE,(s*.499,.601,-1.7),(.057,.043,.012))
    registration(t,.656,-1.67,'06')
    fairing(t,RUBBER,[(-1.748,.693,.357,.478),(-1.693,.781,.344,.49),
                      (-1.542,.812,.339,.489),(-1.433,.785,.345,.46)],.026)
    t.block(STEEL,(0,.445,-1.75),(1.39,.016,.016))
    for s in SIDES:
        t.block(RUBBER,(s*.552,.41,-1.746),(.087,.163,.054),.014)
    _pipe(t,.45,.30,-1.72,.053)
