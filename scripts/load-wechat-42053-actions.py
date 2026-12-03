"""Load one reviewed 4.2.0.53 action component. Never sends.

Default mode is a finite trial with no promotion or retry. --enable-validated
requires the separately authorized daily registration and accepted exact hash;
it can restore/rearm that accepted component without replacing daily transport.
The social callback module remains pinned until WeChat exits.
"""
import argparse
import ctypes as c
import hashlib
import importlib.util
import json
from pathlib import Path
import secrets
import socket
import struct
import time
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
CORE_SHA = 'ac6b174d98ee1b69e95c99a7a39c3197c8c167b7c6d32f5b72c7a7659c104825'
EXE_SHA = '5c2ed2f6894f0477d4e5eb887773f16f524507cf3dff2275b2c57ab5a9867cad'
GROUP = ''
MEMBER = ''
KINDS = {'mentions': ('XiaoyuWechatNative', 'XiaoyuStart', 11360, 1),
         'voice': ('XiaoyuWechatVoice', 'XiaoyuVoiceStart', 11361, 1),
         'social': ('XiaoyuWechatSocial', 'XiaoyuSocialStart', 11362, 3)}


def read(file):
    return json.loads(Path(file).read_text(encoding='utf-8-sig'))


def digest(file):
    return hashlib.sha256(Path(file).read_bytes()).hexdigest()


def health(port, token):
    req = urllib.request.Request('http://127.0.0.1:' + str(port) + '/health',
                                 headers={'Authorization': 'Bearer ' + token})
    with urllib.request.urlopen(req, timeout=3) as response:
        return json.load(response)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--kind', choices=KINDS, required=True)
    parser.add_argument('--confirm-sha256', required=True)
    parser.add_argument('--revision', choices=['callback-v2'])
    parser.add_argument('--enable-validated', action='store_true', help='Use explicit daily registration and accepted hash; never sends')
    args = parser.parse_args()
    if not args.enable_validated:
        parser.error('Public builds require explicit local daily registration')
    name, export, port, limit = KINDS[args.kind]
    directory = ROOT / 'data/wechat-upgrade-research/4.2.0.53' / (args.kind + '-candidate')
    if args.revision:
        if args.kind != 'social':
            raise ValueError('Callback revision applies only to the social candidate')
        directory = directory.parent / args.revision / directory.name
    manifest = read(directory / 'manifest.json')
    dll = directory / (name + '.dll')
    if manifest.get('offlineTest') is not False or manifest.get('version') != '4.2.0.53' or manifest.get('kind') != args.kind or manifest.get('coreSha256') != CORE_SHA or manifest.get('dllSha256') != args.confirm_sha256 or digest(dll) != args.confirm_sha256:
        raise ValueError('Reviewed exact-file production candidate mismatch')
    source_dir = ROOT / 'integrations/wechat' / ('social-native' if args.kind == 'social' else 'native')
    expected_source = {'mentions': 'current-mention-bridge.c', 'voice': 'current-voice-bridge.c',
                       'social': 'current-social-bridge.c'}[args.kind]
    if manifest.get('sourceName') != expected_source or digest(source_dir / expected_source) != manifest['sourceSha256']:
        raise ValueError('Reviewed source has changed')
    for filename, sha in manifest['dependenciesSha256'].items():
        if Path(filename).name != filename or digest(source_dir / filename) != sha:
            raise ValueError('Reviewed dependency has changed')
    if args.enable_validated:
        validation = read(directory / 'validation.json')
        daily_registration = read(ROOT / 'data/wechat-upgrade-research/4.2.0.53/daily-actions.json')
        flags = {'mentions': ['mentionValidated'], 'voice': ['voiceBubbleVerified'],
                 'social': ['quoteVerified', 'forwardVerified', 'pokeVerified', 'taskLifecycleVerified']}[args.kind]
        if daily_registration.get('enabled') is not True or daily_registration.get('version') != '4.2.0.53' or daily_registration.get('components', {}).get(args.kind) != args.confirm_sha256 or validation.get('confirmed') is not True or validation.get('clientConfirmed') is not True or validation.get('dllSha256') != args.confirm_sha256 or validation.get('coreSha256') != CORE_SHA or not all(validation.get(k) is True for k in flags):
            raise ValueError('Daily use not explicitly registered and accepted')
        limit = 512 if args.kind == 'social' else 100000
    spec = importlib.util.spec_from_file_location('loader', ROOT / 'scripts/load-wechat-native.py')
    loader = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(loader)
    daily = read(ROOT / 'data/wechat-native-research/session.json')
    settings = read(ROOT / 'data/wechat-connection.json')
    current = health(daily['port'], daily['token'])
    account = current.get('accountDirectory', '')
    if current.get('verified') is not True or current.get('version') != '4.2.0.53' or current.get('pid') != daily['pid'] or not account.startswith(settings['account'] + '_'):
        raise ValueError('Daily client/account identity mismatch')
    if args.enable_validated and daily_registration.get('account') != settings['account']:
        raise ValueError('Daily action account registration mismatch')
    modules = loader.modules(daily['pid'])
    for basename, sha in [('weixin.dll', CORE_SHA), ('weixin.exe', EXE_SHA)]:
        matches = [m for m in modules if Path(m['path']).name.lower() == basename]
        if len(matches) != 1 or digest(matches[0]['path']) != sha:
            raise ValueError('Exact live client fingerprint mismatch')
    present = [m for m in modules if Path(m['path']) == dll]
    state_file = directory / ('daily-session.json' if args.enable_validated else 'trial-session.json')
    previous = None
    if present:
        if not args.enable_validated or len(present) != 1:
            raise ValueError('Candidate already loaded; do not repeat')
        for filename in ['daily-session.json', 'trial-session.json']:
            f = directory / filename
            if f.exists():
                candidate = read(f)
                if candidate.get('pid') == daily['pid'] and candidate.get('dllSha256') == args.confirm_sha256 and candidate.get('healthVerified') is True:
                    previous = candidate
                    break
        if not previous:
            raise ValueError('Loaded module ownership unconfirmed; do not rearm')
        live = health(previous['port'], previous['token'])
        if live.get('verified') is not True or live.get('pid') != daily['pid'] or live.get('accountDirectory') != account or live.get('version') != '4.2.0.53':
            raise ValueError('Loaded action identity changed')
        if live.get('limit', live.get('submissionLimit')) == limit:
            previous['dailyEnabled'] = True
            state_file.write_text(json.dumps(previous, indent=2), encoding='utf8')
            state_file.chmod(0o600)
            print(json.dumps({'kind': args.kind, 'dailyReady': True, 'reused': True}))
            return
        if args.kind == 'social':
            # All three current tasks have been accepted, completed, destroyed
            # and visually confirmed. Raising the local quota sends no message.
            req = urllib.request.Request('http://127.0.0.1:' + str(previous['port']) + '/activate',
                                         data=b'', headers={'Authorization': 'Bearer ' + previous['token']})
            with urllib.request.urlopen(req, timeout=3) as response:
                result = json.load(response)
            if result.get('active') is not True or health(previous['port'], previous['token']).get('limit') != limit:
                raise ValueError('Social daily promotion unconfirmed; do not repeat')
            previous.update(dailyEnabled=True, dailyLimit=limit)
            state_file.write_text(json.dumps(previous, indent=2), encoding='utf8')
            state_file.chmod(0o600)
            print(json.dumps({'kind': args.kind, 'dailyReady': True, 'promoted': True}))
            return
    if not present and state_file.exists() and read(state_file).get('pid') == daily['pid']:
        raise ValueError('A trial record already exists for this process; inspect before continuing')
    if not present:
        with socket.socket() as check:
            check.bind(('127.0.0.1', port))
    token = secrets.token_hex(32)
    outgoing = directory / 'outgoing'
    if args.enable_validated and args.kind == 'voice':
        outgoing = ROOT / 'data/wechat-native-research/voice-outgoing'
    outgoing.mkdir(exist_ok=True)
    if args.kind == 'social':
        def field(value, size):
            b = value.encode()
            if len(b) >= size:
                raise ValueError('Trial field too long')
            return b + b'\0' * (size - len(b))
        config = struct.pack('<5I65s129s129s129s129s3x', 0x32535958, 604, daily['pid'], port,
                             limit, field(token, 65), field(account, 129), field(settings['account'], 129),
                             field(GROUP, 129), field(MEMBER, 129))
    else:
        config_object = loader.start_config(daily['pid'], port, limit, token, account,
                                            16 if args.kind == 'mentions' else 1, outgoing)
        if args.kind == 'voice':
            config_object.magic = 0x31565958
        config = bytes(config_object)
    stop_export = {'mentions': 'XiaoyuStop', 'voice': 'XiaoyuVoiceStop', 'social': 'XiaoyuSocialStop'}[args.kind]
    exports = loader.export_rvas(dll, required={export, stop_export})
    state = {'pid': daily['pid'], 'port': port, 'token': token, 'accountDirectory': account,
             'version': '4.2.0.53', 'dllSha256': args.confirm_sha256, 'dllPath': str(dll),
             'initialLimit': limit, 'loaded': False, 'startAttempted': False,
             'healthVerified': False, 'dailyTransportReplaced': False, 'kind': args.kind,
             'dailyEnabled': args.enable_validated}
    process = loader.k.OpenProcess(0x43a, False, daily['pid'])
    if not process:
        raise OSError('Reviewed native load access unavailable')
    def save():
        state_file.write_text(json.dumps(state, indent=2), encoding='utf8')
        state_file.chmod(0o600)
    try:
        # Write the intention before invoking LoadLibrary, so ambiguous results
        # cannot cause another automatic load on the next invocation.
        save()
        if present:
            if loader.call(process, present[0]['base'] + exports[stop_export]):
                raise OSError('Accepted component stop unconfirmed; no restart')
        else:
            pointer = loader.allocate(process, (str(dll) + '\0').encode('utf-16le'))
            loader.call(process, loader.remote_export(daily['pid'], 'LoadLibraryW'), pointer)
            loader.k.VirtualFreeEx(process, pointer, 0, 0x8000)
        found = [m for m in loader.modules(daily['pid']) if Path(m['path']) == dll]
        if len(found) != 1:
            raise OSError('Candidate module load unconfirmed; stop')
        state['loaded'] = True
        state['startAttempted'] = True
        save()
        pointer = loader.allocate(process, config)
        result = loader.call(process, found[0]['base'] + exports[export], pointer)
        loader.k.VirtualFreeEx(process, pointer, 0, 0x8000)
        if result:
            raise OSError('Candidate start refused: ' + str(result))
        for _ in range(10):
            try:
                h = health(port, token)
                if h.get('version') == '4.2.0.53' and h.get('verified') is True and h.get('pid') == daily['pid'] and h.get('accountDirectory') == account and h.get('limit', h.get('submissionLimit')) == limit:
                    state['healthVerified'] = True
                    break
            except (OSError, ValueError):
                pass
            time.sleep(.2)
        if not state['healthVerified']:
            raise OSError('Candidate health unconfirmed; stop without repeating')
    finally:
        loader.k.CloseHandle(process)
        save()
    print(json.dumps({k: state[k] for k in ['kind', 'pid', 'port', 'dllSha256', 'initialLimit',
                                           'loaded', 'healthVerified', 'dailyTransportReplaced']}))


if __name__ == '__main__':
    main()
