# QA: node -> plant locations (independent verification)

Scope: `data/geo/node_locations.csv` (95 rows) vs raw sources. Chain rebuilt with my own code (stdlib only, no reuse of `build_node_locations.py`; only `tools/xlsx_read.py` for cell reading). Scripts: `sessions/.../tmp/qa_geo/{chain,pip,gis1,spot}.py`.
Name test used (mine): shared-token overlap after stop-word removal >= 0.5; MW test: EIA solar-PV MW (Operating + Planned, summed per plant id) within 10% of sum of CDR solar units for the RN; county test: CDR county == EIA county.
As extra independent evidence for medium matches I used the ERCOT GIS Oct 2026 report (project name, county, interconnecting entity), which the engineer used only as a fallback.

## Summary

| # | Check | Result |
|---|---|---|
| 1 | Chain rebuild, 49 plant nodes (plant id exists, lat/lon = EIA to 4 dp, technology solar PV, county, MW, confidence rule) | **PASS** (with 2 flags, see below) |
| 2 | 11 medium matches | **PASS**: 11 confirm, 0 downgrade, 0 reject |
| 3 | Uniqueness of EIA plant id | **PASS** (49 distinct ids, 49 distinct coordinates) |
| 4 | 11 county centroids inside named county | **PASS** (11/11 inside; 14-42 km from the county edge) |
| 5 | 5 random high matches | **PASS** |
| 6 | Bounding box / lat-lon not swapped | **PASS** (60 coordinate rows, all lat 25.8-36.6, lon -106.7..-93.5, all inside a TX county polygon; 35 unmapped rows have no coords) |

## Check 1 details
- All 49 plant ids exist in EIA-860M (TX, Operating or Planned sheet). 0 lat/lon mismatches (tolerance 5e-5 deg).
- Technology: every plant includes Solar Photovoltaic; 9 are co-located with Batteries (hybrids). Solar PV MW was used for comparison.
- Confidence rule: 38 high all have county+MW+name agree in my recomputation (3/3). 11 medium all have exactly 2 of 3 (or 3/3, see 7RNCHSLR_ALL). No rule violations.
- Planned-sheet plants: CHIL_SLR (high), TUL_SLR_ALL (medium); STAR/STRG have both sheets. ERCOT lists these as OPER, so EIA planned status is just later phase/lag; location still valid.
- MW deviations within 10% on all 38 high (largest FILESSLR_PV1 +7.8%, FRYE/others <3%).

### Flags on high matches (not rule violations, but location is weaker than "high" implies)
1. **DIVR_SLR_RN** (EIA 68483 Diver Solar, Limestone): EIA coordinates are only 2 dp (31.25, -96.39) and **the point falls in Robertson County**, 13.7 km from the Limestone line. Probably a rounded EIA coordinate.
2. **NRTN_SLR_RN** (EIA 61967 Norton Solar Farm, Runnels): EIA point (31.5348, -100.1138) **falls in Tom Green County**, 12.5 km from the Runnels line. Name, county text and MW agree, so the plant is right, but the dot is likely off by about 12+ km.

## Check 2: medium-match verdicts

| Node | EIA plant (id) | Evidence | Verdict |
|---|---|---|---|
| 7RNCHSLR_ALL | 7V Solar Ranch (64239) | Fayette = Fayette; 240.0 vs 240.6 MW; name "7V" matches (engineer's matcher scored name=N because of tokenizing "7V"; in my test 3/3). | **confirm** (could be high) |
| BUZI_SLR_RN | Roaring Springs, LLC (68458) | Motley = Motley; 250 vs 251.7 MW; only PV plant in Motley. GIS: Buzios Solar, Motley, 252 MW, interconnecting entity "Roaring Springs Solar, LLC" = EIA owner name. | **confirm** (name link now established) |
| DRCK_SLR_RN | Oak Hill - Dry Creek (64132) | MW 200.0 vs 200.1; name matches. County: CDR says Henderson, EIA and its coordinates say Rusk. GIS: Dry Creek Solar I, **Rusk**, 201 MW, entity "Oak Hill Solar LLC". CDR county is the outlier. Sub DORSW (Dorsett 345 kV) is in Rusk. | **confirm**; county is Rusk |
| FIVEWSLR_ALL | Five Wells Solar Center - Hybrid (66420) | Bell = Bell; name matches; EIA 355.4 vs 321.4 MW (+10.6%, later phase / hybrid). Chillingham (68065, 350 MW) also fits MW in Bell but has a different name and is already a separate node (CHIL_SLR). | **confirm** |
| FWLR_SLR_1 | Crane Solar Project (63519) | Crane = Crane; 150 vs 152.5 MW; only PV plant in Crane. CDR name "Fowler Ranch" does not match; GIS Fowler Ranch Storage is owned by "Crane BESS, LLC" (links Crane name). | **confirm** (moderate) |
| GRYH_SLR_RN | Rockhound A (68592) | Ector = Ector; 245 vs 252.3 MW (-2.9%). GIS: Greyhound Solar, entity "Rockhound Solar 2, LLC dba Greyhound Solar". Other Ector plants (Swift Air I-III, Oberon) do not fit MW. | **confirm** (name link established) |
| MLB_SLR_RN | Millers Branch Solar (69101) | Haskell = Haskell; name matches; EIA 512 MW (all phases) vs 201.5 MW ERCOT; GIS has Millers Branch Solar III 133 MW at POI Quasar (RN substation QUASAR). Phases share the site. | **confirm** (location is the plant cluster; MW mismatch is phases) |
| MRKM_SLR_RN | Markum Solar Farm (67580) | Name matches; 161 vs 161.5 MW. County: CDR McLennan, EIA text Bosque, but **EIA's point is inside McLennan** (9.7 km from Bosque line), so the point agrees with CDR. McLennan alternatives (Copperhead 150, Tokio 170) match only MW, not name. | **confirm** |
| PINN_SLR_RN | Hecate Energy Longhorn Solar (68839) | Jack = Jack; 650 vs 653.7 MW; only PV plant in Jack. GIS: Pinnington Storage, entity "Hecate Energy Longhorn Storage LLC" (same developer/site). | **confirm** |
| SOLARA_UNIT1 | OCI Alamo 7 LLC (59207) | Haskell = Haskell; name matches (CDR "OCI Alamo 7 (Paint Creek)"); 100 vs 112 MW (-10.7%, marginal). Alamo 6 (Pecos, 105 MW) is a different plant in the wrong county. | **confirm** |
| TUL_SLR_ALL | Ray Ranch Solar (67837) | Goliad = Goliad; 255.2 vs 256.2 MW. GIS: Tulsita Solar, Goliad, 256.2 MW, entity "Ray Ranch Solar LLC" = EIA name. | **confirm** (name link established) |

All medium points remain valid as plant markers; none needs county_centroid fallback.

## Check 3
No plant id used twice, no duplicate plant coordinates. Shared coordinates exist only among county_centroid rows (ANDMDSLR_ALL and JADE_SLR_ALL share the Scurry centroid; AURO_SLR_RN and MAND_SLR_RN share Milam). That is expected, as they are approximate; the app should not read them as the same plant.

## Check 4
All centroids inside their county polygons (point-in-polygon on web/geo/tx_counties.js, simplified to about 0.1 km; nearest edge distance >= 14.2 km, so simplification is irrelevant): Scurry, Milam, Victoria, Hill, Falls, Kaufman, San Patricio, Dawson, Pecos.

## Check 5 (random seed 20261128)
STAM_SLR_ALL, FAGUSSLR_RN, EIFSLR_UNIT1, ASCK_SLR_RN, OUTP_SLR_RN: for each, NP4-160-SG units -> CDR unit rows -> EIA plant reconciled.
- STAM: units STAM_SLR_SOLAR1/2 (+ESR1), CDR Stampede Solar, Hopkins, 256.3 MW -> EIA 67762 Stampede Solar Hybrid, Hopkins, 255.9 MW, (33.201315, -95.31923). Match.
- FAGUS: UNIT2/UNIT3, CDR Fagus Solar Park, Childress, 333.0 MW -> EIA 67123, Childress, 331.6 MW, (34.350994, -100.0493). Match.
- EIFFEL: UNIT1, Lamar, 241.0 MW -> EIA 66471 Eiffel Solar Project, Lamar, 240.0 MW, (33.599167, -95.52506). Match.
- ASH CREEK: SOLAR1/2, Hill, 417.7 MW -> EIA 66774, Hill, 408.9 MW (-2.1%), (31.900806, -97.03373). Match.
- OUTPOST: UNIT1/2, Webb, 517.1 MW -> EIA 68838 Hecate Energy Outpost Solar, Webb, 515.0 MW, (27.85923, -99.16174). Match.
CSV lat/lon and capacity_mw equal expected values in all five.

## Required changes to node_locations.csv (not applied)
1. DIVR_SLR_RN: set confidence high -> medium and add note "EIA coordinate is 2-dp and lies in Robertson County, ~14 km from the Limestone line; position approximate" (or switch to county_centroid if the map must be county-faithful).
2. NRTN_SLR_RN: same treatment: high -> medium with note "EIA point lies in Tom Green County, ~12 km from the Runnels line".
3. DRCK_SLR_RN: update evidence text/county to Rusk (GIS Oct 2026 INR 23INR0286 Dry Creek Solar I, Rusk; entity Oak Hill Solar LLC); keep medium or raise to high.
4. BUZI_SLR_RN, GRYH_SLR_RN, TUL_SLR_ALL: optional: add the GIS interconnecting-entity link to evidence (Roaring Springs Solar LLC; Rockhound Solar 2 dba Greyhound Solar; Ray Ranch Solar LLC). That makes name agreement real and justifies raising to high.
5. 7RNCHSLR_ALL: optional upgrade to high (name "7V" matches; matcher's tokenization missed it).
6. MATCHING_REPORT.md: the "Medium with county mismatch" note for MRKM should mention EIA's point lies in McLennan (consistent with CDR).

## Residual risks
- Coordinates are EIA plant locations (proxy), not the electrical node; hybrids and multi-phase plants (MLB, FIVEW) may place the dot in a different phase site.
- Only DIVR and NRTN points were checked as being in a different county than stated; I did not check other EIA coordinates against ground truth beyond county containment (all other 47 agree with the stated county, except DRCK/MRKM which are explained).
- County-and-MW-only matches (FWLR, GRYH, PINN, BUZI) rely on being the sole PV plant of that size in the county; GIS entity names support them but GIS is a secondary source.
- The 11 county centroids and 35 unmapped nodes were not verified for correct county (only that the centroid is inside the named county); ambiguity between candidates in the same county was taken from the engineer's report and not re-ranked.
- CDR is Dec 2025 vs EIA Oct 2026; plant renames/phases could shift MW comparisons.
- Boundary check used a simplified polygon file, not the raw Census KML.
