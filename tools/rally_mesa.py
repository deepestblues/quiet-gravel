"""Mesa 66 desert pickup. The roll hoop, lamp bar and cargo come off together."""
from rally_models import *


def mesa(parts):
    shell = parts['shell']
    ends = [(-2.355,.87,1.076),(-2.274,.905,1.100),(-.51,.905,1.100),
            (-.45,.91,1.083),(.84,.91,1.101),(1.97,.891,1.052),(2.146,.831,.993)]
    profile = coachwork(shell, ends, [(-1.45,.44),(1.35,.44)], .414, .114,
                        clearance=.049, flare=.077, trim=BAND,
                        bed=(-.50,.76,.69))
    greenhouse(shell, (.826,-.469,.423,-.382,1.066,1.590,.799,.685),
               [(.035,.948,.061,.921)], estate=True)
    rolling(parts,.44,.32,spokes=9,steel=True,rim=.574)
    wheel = parts['wheel']
    # Stagger the blocks across the outer shoulder, clear of the sidewall and rim.
    for i in range(24):
        angle = math.tau*i/24
        wheel.add(kit.box(.278,.023,.065), '#202125',
                  kit.T(r=(angle,0,0)) @ kit.T((0,.432,0),(0,(-1)**i*.082,0)))
    mesa_panels(shell,profile)
    mesa_front(parts['nose'])
    mesa_tail(parts['tail'])
    mesa_bed(parts['roof'],wheel)


def mesa_panels(m,profile):
    # The bonnet stripes end just before the leading edge rolls over.
    for x0,x1 in [(-.232,.232),(-.285,-.259),(.259,.285)]:
        for a,b in [(.846,1.46),(1.46,1.97)]:
            m.surface(BAND,[(x,profile(z)[1]+.005,z) for x,z in
                            [(x0,a),(x0,b),(x1,b),(x1,a)]], (0,1,0))
    for s in SIDES:
        # Body-colour reveal between the side flash and each painted arch.
        def stripe(z0,z1,x):
            for low,high,mat in [(.855,.959,BAND),(.799,.837,'#e99536')]:
                m.surface(mat,[(s*x,low,z0),(s*x,low,z1),(s*x,high,z1),(s*x,high,z0)],(s,0,0))
        stripe(-.835,-.508,.913)
        stripe(-.448,.739,.918)
        stripe(-2.267,-2.067,.913)
        m.block(BLACK,(s*.909,.753,-.479),(.018,.632,.023))
        path=[(-.39,.991),(-.39,.569),(-.354,.517),(-.297,.501),
              (.599,.501),(.656,.518),(.69,.57),(.69,.987)]
        m.wire(PAINT+'*0.33',[(s*.921,y,z) for z,y in path],.006,5)
        m.block(RUBBER,(s*.924,.881,-.24),(.031,.06,.204),.014)
        m.block(SILVER,(s*.941,.888,-.24),(.028,.037,.165),.012)
        m.block(AMBER,(s*.927,.895,.734),(.029,.051,.081),.012)
        # Tubular rock sliders and a raised metal tread below each door.
        m.wire(RUBBER,[(s*.805,.413,-.815),(s*.935,.375,-.759),
                       (s*.964,.374,-.688),(s*.964,.374,.602),
                       (s*.935,.375,.687),(s*.805,.413,.729)],.035,8)
        m.block(STEEL,(s*.941,.417,.07),(.115,.032,.836),.014)
        for z in (-.27,-.154,-.038,.078,.194,.31,.426):
            m.block(SLATE,(s*.954,.435,z),(.077,.007,.029))
        m.block(RUBBER,(s*.841,.333,-2.003),(.317,.372,.031),rx=.106)
        m.block(STEEL,(s*.841,.445,-2.012),(.279,.041,.018),rx=.106)
    # The rear axle and sump are visible below the body from the chase camera.
    m.wire(BLACK,[(-.681,.357,-1.45),(.681,.357,-1.45)],.066,8)
    m.add(kit.ico(.171,.129,.146,2),RUBBER,kit.T((0,.355,-1.45)))


def mesa_front(m):
    # The recessed grille, circular lamps and corner indicators share a surround.
    m.block(STEEL,(0,.798,2.143),(1.65,.369,.062),.029)
    m.block(BLACK,(0,.798,2.168),(1.591,.313,.049),.022)
    for y in (.689,.734,.779,.824,.869,.914):
        m.block(SLATE,(0,y,2.198),(.882,.017,.021))
    m.block(SILVER,(0,.815,2.215),(.233,.065,.022))
    m.block(BAND,(0,.815,2.227),(.166,.036,.008))
    for s in SIDES:
        at = kit.T((s*.617,.8,2.185),(math.pi/2,0,0))
        m.add(kit.lathe([(.145,-.036),(.151,.007),(.143,.032),(.125,.037)],20,
                        (False,False)),SILVER,at)
        m.add(kit.lathe([(.126,.022),(.122,.041),(.079,.054)],20,
                        (False,True)),HEAD,at)
        m.block(AMBER,(s*.797,.792,2.163),(.069,.151,.074),.021)
        m.block(AMBER,(s*.887,.798,2.028),(.036,.067,.122),.015)
    # Rounded steel grille guard with two feet tied into the skid plate.
    m.wire(RUBBER,[(-.847,.54,2.099),(-.822,.54,2.214),(-.729,.54,2.285),
                   (.729,.54,2.285),(.822,.54,2.214),(.847,.54,2.099)],.067,10)
    m.wire(RUBBER,[(-.435,.45,2.322),(-.435,.952,2.322),(-.412,1.01,2.316),
                   (-.354,1.035,2.312),(.354,1.035,2.312),(.412,1.01,2.316),
                   (.435,.952,2.322),(.435,.45,2.322)],.041,10)
    m.block(STEEL,(0,.389,2.076),(1.032,.057,.513),.021,rx=-.441)
    for s in SIDES:
        m.wire(SLATE,[(s*.44,.531,2.284),(s*.44,.47,2.12)],.046)
        m.block(BAND,(s*.638,.478,2.293),(.084,.114,.131),.018)


def mesa_tail(m):
    m.block(PAINT,(0,.858,-2.33),(1.544,.474,.105),.028)
    m.block(RUBBER,(0,1.095,-2.33),(1.522,.045,.103),.014)
    m.block(PAINT+'*0.74',(0,.831,-2.383),(1.355,.241,.026),.012)
    m.block(PAINT,(0,.823,-2.39),(1.309,.202,.022))
    m.block(BLACK,(0,1.003,-2.393),(.358,.084,.036),.016)
    m.block(STEEL,(0,1.013,-2.414),(.286,.03,.021))
    registration(m,.825,-2.413,'66')
    for s in SIDES:
        m.block(RUBBER,(s*.815,.846,-2.36),(.176,.372,.091),.026)
        for y,h,mat in [(.727,.082,ICE),(.851,.138,TAIL),(.966,.063,AMBER)]:
            m.block(mat,(s*.815,y,-2.402),(.13,h,.041),.015)
        m.block(STEEL,(s*.468,.644,-2.387),(.196,.039,.037),.013)
    fairing(m,RUBBER,[(-2.461,.768,.516,.613),(-2.424,.891,.497,.626),
                      (-2.31,.913,.497,.626),(-2.18,.887,.507,.612)],.026)
    m.block(STEEL,(0,.628,-2.423),(1.297,.012,.078))
    outlet = kit.T((.55,.45,-2.42),(-math.pi/2,0,0))
    m.add(kit.lathe([(.055,-.294),(.061,-.054),(.061,0),(.048,0)],14,
                    (False,False)),STEEL,outlet)
    m.add(kit.cyl(.049,.049,.008,14,y0=-.022),BLACK,outlet)


def mesa_bed(m,wheel):
    # Corrugated bed liner, braced hoop and four lamps above the cab.
    m.block(SLATE,(0,.693,-1.40),(1.52,.022,1.78))
    for i in range(-5,6):
        m.block(RUBBER,(i*.127,.707,-1.399),(.041,.014,1.747))
    for s in SIDES:
        m.block(RUBBER,(s*.825,1.104,-1.415),(.148,.046,1.824),.016)
        m.block(SLATE,(s*.68,.731,-.67),(.146,.069,.233),.018)
        m.wire(RUBBER,[(s*.68,1.659,-.67),(s*.674,1.563,-.806),
                       (s*.674,.757,-1.519)],.039,8)
    m.wire(RUBBER,[(-.68,.721,-.67),(-.68,1.665,-.67),(-.656,1.731,-.67),
                   (-.598,1.761,-.67),(.598,1.761,-.67),(.656,1.731,-.67),
                   (.68,1.665,-.67),(.68,.721,-.67)],.048,10)
    for x in (-.504,-.168,.168,.504):
        m.block(SLATE,(x,1.794,-.668),(.062,.078,.083))
        at = kit.T((x,1.915,-.668),(math.pi/2,0,0))
        m.add(kit.lathe([(.054,-.092),(.118,-.046),(.125,.041),(.117,.072),
                         (.101,.076)],16,(True,False)),RUBBER,at)
        m.add(kit.lathe([(.105,.072),(.096,.085),(.064,.094)],16,
                        (False,True)),GOLD,at)
    # Two latched equipment cases and a tilted matching spare on its cradle.
    for s,body in [(-1,'#ab8050'),(1,BAND)]:
        x = .372*s
        m.block(body,(x,.848,-.91),(.455,.271,.433),.031)
        m.block(BLACK,(x,.978,-.91),(.46,.031,.439),.014)
        m.block(body,(x,1.022,-.91),(.474,.076,.451),.019)
        m.block(RUBBER,(x,1.064,-.91),(.178,.022,.053))
        for dx in (-.154,.154):
            m.block(STEEL,(x+dx,.974,-1.138),(.041,.09,.014))
    spare = kit.T((0,1.047,-1.742),(.447,0,math.pi/2))
    m.addfm(wheel.V,wheel.F,[wheel.pal[i] for i in wheel.FM],spare)
    for x in (-.214,.214):
        m.block(SLATE,(x,.838,-1.963),(.063,.254,.176),.019)
        m.wire('#b87a43',[(x,.72,-2.231),(x,1.351,-2.015),
                          (x,1.068,-1.34),(x,.725,-1.212)],.022,4)
        m.block(STEEL,(x,1.246,-1.759),(.064,.029,.077),rx=.447)
