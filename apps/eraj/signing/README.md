# Signing key for the sideloaded APK

`eraj-debug.keystore` is a standard Android **debug** key (password `android`). It is committed on purpose so every
CI build is signed with the same key: Android only installs an update over the old app when the signatures match.

It is not a secret and gives no protection: only install Eraj APKs that Claude sends you or that come from this repo.
Before a Play Store release, make a real release key and keep it in a GitHub secret instead.
