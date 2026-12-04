import os, signal
me = os.getpid()
for pid in os.listdir('/proc'):
    if not pid.isdigit() or int(pid) == me:
        continue
    try:
        cmd = open(f'/proc/{pid}/cmdline', 'rb').read().replace(b'\0', b' ').decode(errors='ignore')
    except Exception:
        continue
    if 'chromium' in cmd and ('build/flags-' in cmd or 'build/t2-' in cmd or 'build/chrome-probe' in cmd or 'build/chrome-' in cmd or 'build/chrome-qa' in cmd):
        try:
            os.kill(int(pid), signal.SIGKILL)
        except Exception:
            pass
