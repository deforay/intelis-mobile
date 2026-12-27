#!/bin/bash
# Builds the signed bundle for Google Play. The password stays in its file.
# Usage: build-release.sh <gradle zip> <keystore> <password file> <key alias> <output aab>
set -euo pipefail
cd "$(dirname "$0")/.."
unset INTELIS_TEST_BUILD
if [ -n "$(git status --porcelain)" ]; then
    echo "Commit or remove the open changes first." >&2
    exit 1
fi
npx expo prebuild -p android --no-install --clean
sed -i '' "s#^distributionUrl=.*#distributionUrl=file\\\\://$1#" android/gradle/wrapper/gradle-wrapper.properties
(cd android && ./gradlew :app:bundleRelease --console=plain -q)
rm -f "$5"
cp android/app/build/outputs/bundle/release/app-release.aab "$5"
# Gradle signs with the debug key. Google Play accepts one signature only.
zip -q -d "$5" 'META-INF/*.SF' 'META-INF/*.RSA' 'META-INF/MANIFEST.MF'
jarsigner -keystore "$2" -storepass:file "$3" -keypass:file "$3" "$5" "$4" > /dev/null
jarsigner -verify "$5" | grep -q "jar verified"
echo "Signed: $5"
