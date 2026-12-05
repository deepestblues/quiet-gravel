# Zürich city map: reference photos

Screenshots from Google Earth (3D view, taken 2026-12-04 by Amin), for **looking at only**: how the buildings, roofs
and ground along the route really look, so the map's facades, roof colours and ground textures can be matched by eye.
Never trace, measure or extract anything from them (Google's terms; see `docs/zurich-city-map.md`, "The data"). The
geometry comes from swisstopo, Stadt Zürich's 3D model and OpenStreetMap. Imagery © Google, Landsat / Copernicus,
Airbus, Maxar Technologies and their other data providers, as Google Earth credits them.

All are 1800 × 1349 JPGs of an iPad screen; Google Earth's search bar, buttons and place labels are part of the picture,
and the scale bar at the bottom (10, 20 or 30 m) says how close the view is. The views are oblique unless the table says
top-down, and north is not always up.

## Where the route runs

Metres along the route ("Main 2", `ZH2_DEM.route` in `src/c9_zurich2_dem.js`; x and z in the map's frame, see
`docs/zurich-city-map.md`), with the street it follows (from OpenStreetMap's street names):

| Metres | Street | Map x, z at the start | What is there |
|---|---|---|---|
| 0–60 | the GLC forecourt (no street) | 698, −470 | the start in front of ETH GLC |
| 60–565 | Gloriastrasse | 638, −463 | the hairpin round the ASVZ, Careum, the Careum tower and the Platte (345–548), down to the University |
| 565–860 | Rämistrasse | 402, −200 | the junction below the University, then past FIM, the USZ and the ETH main building's front |
| 860–1000 | Tannenstrasse | 296, −475 | along the ETH main building's north side, past TAN |
| 1000–1200 | Leonhardstrasse | 177, −434 | under the Polyterrasse (the open cut, 1004–1172 m, `ZH2_DEM.cuts`) |
| 1200–1460 | Künstlergasse | 240, −244 | beside the University and the natural history museum, past the Kantonsschule and the Rechberggarten |
| 1460–1900 | Seilergraben | 223, −13 | the corner at the Haus zum Rechberg, then the old town on the left, the raised Hirschengraben on the right |
| 1900–1991 | Central | 40, −367 | under the Polybahn's truss into Central (the route ends before the Limmat) |

## The photos

In route order. A photo's metres are rough: about what it shows of the route.

| File | Metres | Where | What to look at |
|---|---|---|---|
| `01-glc-gloriarank-oblique.jpg` | 0–250 | The start and the Gloriarank, from the south-west | ETH GLC (dark grey grid facade, green roof with solar panels in strips), ETZ and ETF (light grey 1960s blocks with ribbon windows, ETF's green copper roof), the ASVZ Sport Center Gloriarank (rust-brown slatted facade, solar panels on its roof), the blue-grey block beside it, UZH HAH (green roof), the big building site south of Gloriastrasse |
| `02-glc-forecourt-hairpin-topdown.jpg` | 0–200 | The start, from straight above (top-down) | The GLC forecourt is asphalt and concrete (not a lawn), the statue on its small planted island, the ramp down to ETF's garage, the hairpin round the ASVZ with its tram tracks and yellow markings, the yellow crossing on Gloriastrasse, the hospital building's red-brown gravel roof |
| `03-gloriastrasse-hah-careum-site.jpg` | 150–350 | Gloriastrasse looking north-east | Careum (dark red brick blocks, green roofs), UZH HAH, the grey-blue concrete cube, the building site (dirt, site huts, white tents, diggers) with red-and-white poles along the street, the tram line in the street's middle |
| `04-gloriastrasse-tower-sportsground.jpg` | 300–450 | The Careum tower and the Platte | The white tower block (Careum Hochhaus, in scaffolding), the sports ground with its red running track and the white air dome, the red cycle lane, yellow crossings, site containers (blue, green, yellow) and the round old hospital building with its brown hipped roof; UZH PLM (ochre, labelled) on the left |
| `05-gloriastrasse-trees-parking.jpg` | 400–560 | Down Gloriastrasse towards Rämistrasse | Street trees on both sides of the tram line, the hospital park's car parks (cars in bays), the air dome and track, the tram junction at the bottom with yellow crossings |
| `06-uzh-main-building-junction.jpg` | about 560 | The junction below the University | The University of Zürich main building (sandstone, brown tile roofs, the tower's green copper dome), its garden terraces, the tram junction's curves and crossings, the car park in the trees |
| `07-raemistrasse-eth-fim-usz.jpg` | 560–860 | Rämistrasse | The ETH main building and FIM (sandstone, dark slate roofs), the dome, the hospital (USZ, white with blue blinds), the park, the tram line down the middle |
| `08-eth-main-building-dome.jpg` | 700–860 | The ETH main building's front | The dome (dark slate), the half-round forecourt (light paving), the courtyards' glass roofs, the USZ building opposite, the tram stop |
| `09-eth-main-building-polyterrasse-leonhardstrasse.jpg` | 860–1180 | The ETH main building from the west, the Polyterrasse | The whole main building (sandstone walls, dark grey slate roofs, flat grey roofs between, two courtyards with glass roofs), the dome, Tannenstrasse along its north side (top left, tram tracks, yellow crossings) and the corner at TAN (bottom left, red cycle lane), the Polyterrasse (big square of light grey slabs, benches), and below it the lower terrace's green roof with rows of orange benches and Leonhardstrasse running along under it (the open cut); the natural history museum and villas behind |
| `10-kuenstlergasse-uzh-museum-kantonsschule.jpg` | 1180–1350 | The University and the museum from the west | The natural history museum's front (sandstone, a green copper porch roof, a sunken forecourt), the University behind it (brown tile roofs, the copper-domed tower, a glass roof), the street in front of the museum with cars parked on both sides, Künstlergasse going up on its right with parked cars under trees, a terraced University building beside it (green roof, a long basin, glass strip), the Kantonsschule (neo-Gothic, dark slate roof, gables, its tarmac yard) and the Friedenskirche on the right, the Rechberggarten at the top |
| `11-kuenstlergasse-rechberggarten-terraces.jpg` | 1300–1420 | Künstlergasse, close | Künstlergasse curving down between the University's terraces (a green roof, the basin, rows of white roof lights, a stone sculpture tower) and the Kantonsschule's big trees; a narrow street: dark asphalt, yellow dashes at its edges, a low wall; the Rechberggarten's terraces above |
| `12-rechberggarten-haus-zum-rechberg.jpg` | 1380–1480 | The Rechberggarten and the Haus zum Rechberg | The baroque garden in terraces (lawns, gravel paths, clipped trees, flower beds, a glasshouse, a pond), the Haus zum Rechberg (cream walls, dark tile hipped roofs, dormers), Künstlergasse curving down beside the garden to Seilergraben (top right, tram tracks), old houses and the Kantonsschule on the right, the conservatory (flat grey roof) top left |
| `13-haus-zum-rechberg-seilergraben-corner.jpg` | 1440–1510 | The corner of Künstlergasse and Seilergraben, close | The Haus zum Rechberg's roofs (dark brown tiles, green copper hips, white dormers), the house beside the road (tile roof, green shutters), the corner with yellow crossings and a yellow bike lane line, Seilergraben's tram tracks and stop, the old town's houses across it (white, cream, pink, red tile roofs) |
| `14-seilergraben-old-town-kantonsschule.jpg` | 1480–1650 | Seilergraben, looking north | The street: tram tracks in the middle, lanes with arrows, yellow crossings; the old town on the left (narrow houses wall to wall, steep brown tile roofs, many colours), the Kantonsschule on the right (sandstone and red stone bands, slate roof, its yard with games painted on), Hirschengraben raised on the right behind a wall (parked cars, blue site huts, a 30 on the road), the Haus zum Rechberg at the bottom right, the Predigerkirche at the top left |
| `15-seilergraben-zentralbibliothek-predigerkirche.jpg` | 1600–1800 | Seilergraben at the Zentralbibliothek | The Predigerkirche (white walls, tall Gothic windows, brown tile roof, a thin red spire), the Zentralbibliothek (grey roofs, glass roof lights), old houses wall to wall on the left; the Friedenskirche (white, grey roof), a red brick villa and a white one on the right; the wall between Seilergraben and the raised Hirschengraben with its parked cars; gantries over the road, yellow crossings |
| `16-seilergraben-old-town-blocks.jpg` | 1700–1880 | Seilergraben, further north | Long rows of 19th-century blocks on the left (cream, yellow, pink, light green plaster, mansard roofs with rows of dormers, roof terraces), the raised Hirschengraben on the right with parked cars and street trees (autumn colours), villas and church buildings behind it (white, pink, tile roofs), a garden with a round lawn |
| `17-seilergraben-polybahn-bridge.jpg` | 1850–1950 | Towards Central | The Polybahn's grey steel truss crossing high over the road, its track going up the hill on the right, the road (tram tracks, yellow lines, parked cars on the right), old blocks on the left, a red building with a solar roof and a tile-roofed one on the right; Central and the Limmat at the top left |
| `18-central-polybahn-truss.jpg` | 1900–1991 | Central from the south | The truss over the road, the tram islands (long curved grey roofs), Central's tracks and yellow crossings, the Limmat quay with lamps, Hotel Central (pale green walls, green shutters, a round corner, green umbrellas), the glass-and-stone block beside it, villas on the hill (right) behind a stone wall |
| `19-central-tram-islands-topdown.jpg` | 1950–1991 | Central from straight above (top-down) | The three curved tram islands with their roofs, the curves of the tram tracks, yellow crossings and markings, the Bahnhofbrücke and the quay wall to the Limmat (left), Hotel Central with its café terrace, the Polybahn's lower station (bottom right), the truss (right edge) |
| `20-careum-forecourt-pestalozzistrasse.jpg` | 280–330 | The Careum | The Careum's forecourt and pavements, Pestalozzistrasse going off the road with its parking and motorcycle bays, the yellow zebras, the lane lines and the dashed yellow bike lane |
| `21-careum-glt-crossings-tram-stop.jpg` | 320–400 | From the Careum to the GLT | The crossings and their zebras, the red bike-lane section, Zone 30 on the side street, the tram stop and its platform, the GLT's white banded front |
| `22-glt-tall-buildings-junction-sports-field.jpg` | 380–470 | The tall buildings and the junction | The Careum Hochhaus in scaffolding, the GLT, ZZM and ZUI, the junction with its give-way lines, the edge of the sports field |
| `23-sports-field-asvz-tram-junction-usz-car-park.jpg` | 450–560 | The sports field to the UZH | The red running track and pitch, the long-jump pit under its cover, the ASVZ building and the white inflatable hall, the tram junction on Rämistrasse, the car park before the UZH under trees |

Photos 20-23 were sent at 2048 × 1535 and are kept here at 1800 × 1349 like the others.

Four screenshots sent with 09-19 (`IMG_0410` to `IMG_0413`) were copies of 04 to 07, so they are not here twice.
