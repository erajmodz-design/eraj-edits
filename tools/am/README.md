# tools/am - Alight Motion XML

- `catalog.json` - what real AM projects contain (effects, properties, easing, blend modes). Built by
  `make_catalog.py` from the test projects of github.com/bli-aik/bevy_alight_motion (MIT / Apache-2.0)
  and, later, the owner's own exports.
- `am_build.py plan.json out.xml` - plan + track map -> AM project XML (lints itself).
- `am_lint.py file.xml` - structure/time/keyframe/easing/effect checks; all 178 reference projects pass.
