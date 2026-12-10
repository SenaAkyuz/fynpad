"""Types a test-account value from the environment without showing it to the agent.
Usage: python3 scripts/android/type_secret.py email|password
Reads TEST_EMAIL / TEST_PASSWORD (repo secrets). The value is never printed or logged."""
import os, subprocess, sys

sys.path.insert(0, os.path.dirname(__file__))
from type import prepare_lines, quote_adb_text  # noqa: E402

NAMES = {"email": "TEST_EMAIL", "password": "TEST_PASSWORD"}

if __name__ == "__main__":
    which = (sys.argv[1] if len(sys.argv) > 1 else "").lower()
    var = NAMES.get(which)
    value = os.environ.get(var or "", "")
    if not var or not value:
        print(f"no test {which or 'value'} configured: report sign-in as blocked")
        sys.exit(1)
    log = os.environ.get("ECR_ACTION_LOG")
    if log:
        try:
            with open(log, "a", encoding="utf-8") as f:
                f.write(f"0\ttype\t<{var}>\n")
        except OSError:
            pass
    env = dict(os.environ, ECR_SHIM_QUIET="1")
    subprocess.run(["adb", "shell", "input", "keyevent", "KEYCODE_MOVE_END"], env=env)
    subprocess.run(["adb", "shell", "input", "keyevent", *(["67"] * 40)], env=env)
    line = "".join(prepare_lines(value))
    subprocess.run(["adb", "shell", "input", "text", quote_adb_text(line)], env=env,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print(f"typed the test {which}: check the field on the next screenshot")
