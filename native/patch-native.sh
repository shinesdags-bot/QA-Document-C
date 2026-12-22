#!/bin/bash
# Adds the permissions QA Document Control needs (camera + photo picking for uploads) and wires the version.
set -e
cd "$(dirname "$0")"
if [ -d android ]; then
  M=android/app/src/main/AndroidManifest.xml
  for p in CAMERA; do
    grep -q "android.permission.$p\"" $M || sed -i "s#<uses-permission android:name=\"android.permission.INTERNET\" />#<uses-permission android:name=\"android.permission.INTERNET\" />\n    <uses-permission android:name=\"android.permission.$p\" />#" $M
  done
  grep -q 'android.hardware.camera"' $M || sed -i 's#</manifest>#    <uses-feature android:name="android.hardware.camera" android:required="false" />\n</manifest>#' $M
  G=android/app/build.gradle
  sed -i "s/versionCode 1$/versionCode Integer.parseInt(System.getenv('VERSION_CODE') ?: '1')/; s/versionName \"1.0\"$/versionName System.getenv('VERSION_NAME') ?: '1.0'/" $G
  # navy status bar / theme
  C=android/app/src/main/res/values/colors.xml
  [ -f $C ] || printf '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n</resources>\n' > $C
  for n in colorPrimary colorPrimaryDark colorAccent; do
    grep -q "name=\"$n\"" $C && sed -i "s#<color name=\"$n\">[^<]*</color>#<color name=\"$n\">\#0A2463</color>#" $C || sed -i "s#</resources>#    <color name=\"$n\">\#0A2463</color>\n</resources>#" $C
  done
  cat $C; grep -n "CAMERA\|camera" $M; grep -n "versionCode\|versionName" $G
fi
if [ -d ios ]; then
  P=ios/App/App/Info.plist
  pb(){ /usr/libexec/PlistBuddy -c "Delete :$1" $P 2>/dev/null || true; /usr/libexec/PlistBuddy -c "Add :$1 $2 $3" $P; }
  pb NSCameraUsageDescription string "QA Document Control uses the camera to photograph documents and records you attach."
  pb NSPhotoLibraryUsageDescription string "QA Document Control lets you choose photos to attach to QA documents."
  pb NSPhotoLibraryAddUsageDescription string "QA Document Control can save downloaded images to your photo library."
  pb UIFileSharingEnabled bool true
  pb LSSupportsOpeningDocumentsInPlace bool true
  pb UIStatusBarStyle string UIStatusBarStyleLightContent
  /usr/libexec/PlistBuddy -c "Print" $P | grep -i -e usage -e FileSharing -e StatusBar
fi
