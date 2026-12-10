"""Types a test-account value on the iOS simulator without showing it to the agent.
Usage: python3 scripts/ios/type_secret.py email|password
Reads TEST_EMAIL / TEST_PASSWORD (repo secrets). The value is never printed."""
import os, subprocess, sys, unicodedata

NAMES = {"email": "TEST_EMAIL", "password": "TEST_PASSWORD"}
which = (sys.argv[1] if len(sys.argv) > 1 else "").lower()
var = NAMES.get(which)
value = os.environ.get(var or "", "")
if not var or not value:
    print(f"no test {which or 'value'} configured: report sign-in as blocked")
    sys.exit(1)
UDID = os.environ["UDID"]


def axe(*a):
    return subprocess.run(["axe", *a, "--udid", UDID], capture_output=True, text=True)


axe("key-combo", "--modifiers", "227", "--key", "4")   # Cmd+A
axe("key", "42")
axe("key-sequence", "--keycodes", ",".join(["42"] * 60), "--delay", "0.02")
paste = subprocess.run(["xcrun", "simctl", "pbcopy", UDID], input=value, text=True, capture_output=True)
r = axe("key-combo", "--modifiers", "227", "--key", "25") if paste.returncode == 0 else paste
if r.returncode:
    r = axe("type", unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode())
subprocess.run(["xcrun", "simctl", "pbcopy", UDID], input="", text=True, capture_output=True)  # clear the pasteboard
print(f"failed to type the test {which}" if r.returncode else f"typed the test {which}: check the field on the next screenshot")
