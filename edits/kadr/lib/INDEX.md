# Library of pro mechanics (taken by tools/steal.py; motion and timing only)

Use a move in KADR: `cam=<path>[,all|move|shake][,gain]`, its flashes: `flashcurve=<path>`. A whole reference
timeline: `lib/<name>/recipe.kadr` (placeholder clips S1, S2...).

## Cut-type mix per reference

| reference | cut | zoomblur | smear-h | smear-v | flash | black |
|---|---|---|---|---|---|---|
| collab_demo | 2 | 3 | 0 | 3 | 0 | 17 |
| error | 15 | 3 | 2 | 0 | 1 | 9 |
| insta_gojo | 9 | 12 | 1 | 1 | 2 | 3 |
| sanchezae_demo | 21 | 6 | 1 | 0 | 4 | 37 |
| xenoz_demo1 | 1 | 5 | 3 | 1 | 0 | 16 |
| xenoz_final | 15 | 1 | 0 | 0 | 0 | 2 |
| yuta | 14 | 40 | 22 | 0 | 7 | 3 |

## Punch / push-in (zoom grows)

| move | from | dur s | zoom | rot ° | shake % |
|---|---|---|---|---|---|
| `lib/yuta/cam_36.json` | yuta 29.4s | 0.63 | x2.041 | 4.46 | 4.7 |
| `lib/yuta/cam_71.json` | yuta 48.5s | 0.63 | x2.037 | 5.58 | 4.8 |
| `lib/sanchezae_demo/cam_34.json` | sanchezae_demo 554.3s | 3.92 | x1.992 | 4.56 | 2.7 |
| `lib/yuta/cam_2.json` | yuta 1.6s | 1.13 | x1.859 | 7.94 | 4.3 |
| `lib/insta_gojo/cam_7.json` | insta_gojo 5.5s | 2.55 | x1.811 | 1.73 | 5.9 |
| `lib/yuta/cam_3.json` | yuta 2.7s | 1.37 | x1.768 | 3.93 | 1.7 |
| `lib/insta_gojo/cam_15.json` | insta_gojo 14.2s | 0.93 | x1.763 | 3.31 | 5.6 |
| `lib/sanchezae_demo/cam_26.json` | sanchezae_demo 535.8s | 1.55 | x1.481 | 0.66 | 5.0 |

## Spin / rotation

| move | from | dur s | zoom | rot ° | shake % |
|---|---|---|---|---|---|
| `lib/yuta/cam_10.json` | yuta 7.7s | 1.3 | x1.0 | 14.99 | 4.0 |
| `lib/insta_gojo/cam_3.json` | insta_gojo 0.3s | 0.63 | x1.0 | 11.21 | 2.1 |
| `lib/sanchezae_demo/cam_49.json` | sanchezae_demo 588.2s | 1.38 | x1.376 | 8.25 | 2.0 |
| `lib/yuta/cam_2.json` | yuta 1.6s | 1.13 | x1.859 | 7.94 | 4.3 |
| `lib/yuta/cam_11.json` | yuta 9.0s | 1.87 | x1.0 | 7.24 | 3.0 |
| `lib/sanchezae_demo/cam_33.json` | sanchezae_demo 551.5s | 2.73 | x1.046 | 7.01 | 4.4 |
| `lib/sanchezae_demo/cam_27.json` | sanchezae_demo 537.4s | 3.0 | x1.0 | 6.67 | 1.1 |
| `lib/sanchezae_demo/cam_57.json` | sanchezae_demo 606.6s | 0.93 | x1.0 | 6.33 | 5.7 |

## Hard shake (drops, hits)

| move | from | dur s | zoom | rot ° | shake % |
|---|---|---|---|---|---|
| `lib/sanchezae_demo/cam_16.json` | sanchezae_demo 513.0s | 0.42 | x1.001 | 10.24 | 7.5 |
| `lib/insta_gojo/cam_14.json` | insta_gojo 13.3s | 0.95 | x1.0 | 2.46 | 7.4 |
| `lib/insta_gojo/cam_24.json` | insta_gojo 21.8s | 0.95 | x1.922 | 2.41 | 7.3 |
| `lib/insta_gojo/cam_11.json` | insta_gojo 9.5s | 0.97 | x2.121 | 4.72 | 7.3 |
| `lib/insta_gojo/cam_25.json` | insta_gojo 22.8s | 0.95 | x1.0 | 2.74 | 7.1 |
| `lib/yuta/cam_9.json` | yuta 6.6s | 1.1 | x1.0 | 7.27 | 7.1 |
| `lib/insta_gojo/cam_23.json` | insta_gojo 20.9s | 0.93 | x1.0 | 3.78 | 6.9 |
| `lib/error/cam_24.json` | error 7.4s | 1.23 | x1.436 | 1.52 | 6.9 |

## Soft shake (handheld feel)

| move | from | dur s | zoom | rot ° | shake % |
|---|---|---|---|---|---|
| `lib/sanchezae_demo/cam_27.json` | sanchezae_demo 537.4s | 3.0 | x1.0 | 6.67 | 1.1 |
| `lib/sanchezae_demo/cam_52.json` | sanchezae_demo 599.0s | 1.2 | x1.0 | 6.05 | 1.2 |
| `lib/sanchezae_demo/cam_3.json` | sanchezae_demo 486.3s | 1.75 | x1.003 | 5.46 | 1.1 |
| `lib/sanchezae_demo/cam_38.json` | sanchezae_demo 560.0s | 3.9 | x1.0 | 2.59 | 1.1 |
| `lib/xenoz_final/cam_17.json` | xenoz_final 1678.2s | 2.23 | x1.049 | 1.28 | 1.3 |
| `lib/sanchezae_demo/cam_47.json` | sanchezae_demo 584.0s | 1.37 | x1.0 | 2.32 | 1.3 |
| `lib/sanchezae_demo/cam_50.json` | sanchezae_demo 589.6s | 3.8 | x1.227 | 0.91 | 1.0 |
| `lib/xenoz_final/cam_12.json` | xenoz_final 1667.8s | 1.53 | x1.24 | 4.45 | 1.0 |

## Flash hits inside a shot

| move | from | dur s | zoom | rot ° | shake % |
|---|---|---|---|---|---|
| `lib/sanchezae_demo/cam_67.json` | sanchezae_demo 633.4s | 2.72 | x1.004 | 4.05 | 0.9 |
| `lib/xenoz_demo1/cam_27.json` | xenoz_demo1 506.6s | 3.43 | x1.042 | 30.33 | 16.1 |
| `lib/yuta/cam_42.json` | yuta 33.0s | 0.63 | x1.0 | 4.28 | 4.4 |
| `lib/yuta/cam_77.json` | yuta 52.1s | 0.63 | x1.0 | 2.46 | 4.8 |
| `lib/collab_demo/cam_9.json` | collab_demo 896.4s | 3.27 | x1.0 | 0.11 | 0.1 |
| `lib/sanchezae_demo/cam_15.json` | sanchezae_demo 512.6s | 0.43 | x1.0 | 1.57 | 1.1 |
| `lib/sanchezae_demo/cam_49.json` | sanchezae_demo 588.2s | 1.38 | x1.376 | 8.25 | 2.0 |
| `lib/xenoz_demo1/cam_21.json` | xenoz_demo1 504.8s | 0.43 | x1.0 | 0.36 | 0.8 |
