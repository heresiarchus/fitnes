#!/bin/bash
# Puts the app on the emulator, draws every widget, then uses the app as a person would.
P=app.fitnes.journal
adb logcat -c
npx vite preview --port 4173 >/tmp/preview.log 2>&1 &
adb reverse tcp:4173 tcp:4173
adb shell settings put system time_12_24 24
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb install -r android/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
echo "=== widget pictures"
adb shell am instrument -w $P.test/androidx.test.runner.AndroidJUnitRunner
mkdir -p /tmp/out/widgets
for f in $(adb shell run-as $P ls files/widgets 2>/dev/null | tr -d '\r'); do adb exec-out run-as $P cat files/widgets/$f > /tmp/out/widgets/$f; done
ls /tmp/out/widgets | wc -l
echo "=== use"
NODE_PATH=/tmp/pw/node_modules timeout 600 node .github/android-check/use.cjs
echo "=== crashes"
adb logcat -d | grep -E "FATAL EXCEPTION|AndroidRuntime|ANR in $P|Widget.*(rror|xception)" | head -40
echo "=== pictures"
cd /tmp/out && find . -type f | sort > /tmp/list
tar czf /tmp/out.tgz -T /tmp/list && ls -l /tmp/out.tgz
echo "BEGIN-TGZ"; base64 -w 4000 /tmp/out.tgz; echo "END-TGZ"
