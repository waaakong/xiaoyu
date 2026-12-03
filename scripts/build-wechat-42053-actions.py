"""Build isolated exact-file @, voice and social candidates. Never load or register.

Static ABI evidence and mock success are not real-delivery acceptance.
The previously accepted daily build and its active registration are untouched.
"""
import argparse
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import struct
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
CORE_SHA = 'ac6b174d98ee1b69e95c99a7a39c3197c8c167b7c6d32f5b72c7a7659c104825'
sys.path.insert(0, str(ROOT / 'data/wechat-analysis-libs'))
spec = importlib.util.spec_from_file_location('analysis', ROOT / 'scripts/wechat-native-analyze.py')
analysis = importlib.util.module_from_spec(spec)
spec.loader.exec_module(analysis)


def digest(file):
    return hashlib.sha256(Path(file).read_bytes()).hexdigest()


def build():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--kind', choices=['mentions', 'voice', 'social'])
    parser.add_argument('--revision', choices=['callback-v2'])
    args = parser.parse_args()
    from capstone import Cs, CS_ARCH_X86, CS_MODE_64
    core = analysis.Image('C:/Program Files/Tencent/Weixin/4.2.0.53/Weixin.dll')
    if core.summary()['sha256'] != CORE_SHA:
        raise ValueError('Exact current core mismatch; no candidate built')
    decoder = Cs(CS_ARCH_X86, CS_MODE_64)
    decoder.detail = True
    common = {'XY_IMAGE_SIZE': 204644352, 'XY_ALLOCATE': 0x776931c,
              'XY_FACTORY': 0x7022b0, 'XY_PARAMS': 0xf590, 'XY_SEND': 0x196d290,
              'XY_VECTOR_VTABLE': 0x93dffb8, 'XY_FILE_FACTORY': 0x1cc9160,
              'XY_FILE_OWNER': 0x93afb78, 'XY_FILE_BODY': 0x93afc08,
              'XY_EMOJI_FACTORY': 0x1b59990, 'XY_EMOJI_OWNER': 0x93afdf8,
              'XY_EMOJI_BODY': 0x93afe88}
    voice = {**common, 'XY_VOICE_FACTORY': 0x6ebdfb0,
             'XY_VOICE_BODY': 0x9e14988, 'XY_VOICE_OWNER': 0x9e148f8}
    social = {'XY_IMAGE_SIZE': 204644352, 'XY_ALLOCATE': 0x776931c, 'XY_ROOT_GLOBAL': 0xbb6b788,
              'XY_ROOT_VTABLE': 0x901b0e8, 'XY_MANAGER_VTABLE': 0x90c8bb8,
              'XY_MANAGER_DISPATCH': 0x32f0a0, 'XY_APP_TASK_CTOR': 0x3a0cb30,
              'XY_PAT_TASK_CTOR': 0x39b4570, 'XY_HOLDER_WRITE': 0x68f910,
              'XY_HOLDER_DATA': 0x68f950, 'XY_HOLDER_SIZE': 0x68f980,
              'XY_APP_INFO_HEADER': 0x97f23a0, 'XY_PAT_INFO_HEADER': 0x97ecb30,
              'XY_PAT_RESPONSE_OFFSET': 0xe8, 'XY_PAT_TASK_VTABLE': 0x97ed138,
              'XY_APP_TASK_VTABLE': 0x97f2a38}
    # Require the actual constructor field layout, not a similar prologue.
    def instructions(rva):
        return list(decoder.disasm(core.read(rva, core.functions[rva] - rva), rva))
    text_ctor = instructions(0x775600)
    if not any('0x778' in i.op_str for i in text_ctor):
        raise ValueError('At-list std::string constructor field not found')
    voice_ctor = instructions(0x6ebf170)
    for offset in ['0x758', '0x778', '0x798']:
        if not any(offset in i.op_str for i in voice_ctor):
            raise ValueError('Voice constructor field missing: ' + offset)
    factory = instructions(voice['XY_VOICE_FACTORY'])
    if not any(i.mnemonic == 'call' and i.op_str == '0x6ebf170' for i in factory):
        raise ValueError('Voice factory/constructor edge changed')
    table = 0x97ed138
    getter = struct.unpack('<Q', core.read(table + 32, 8))[0] - core.pe.OPTIONAL_HEADER.ImageBase
    if core.read(getter, 8) != bytes.fromhex('488d81e8000000c3'):
        raise ValueError('Pat response getter layout changed')
    if struct.unpack('<Q', core.read(social['XY_MANAGER_VTABLE'] + 40, 8))[0] - core.pe.OPTIONAL_HEADER.ImageBase != social['XY_MANAGER_DISPATCH']:
        raise ValueError('Manager dispatch vtable mismatch')
    native_points = [0x776931c, 0x7022b0, 0x775600, 0xf590, 0x196d290,
                     0x93dffb8, 0x1cc9160, 0x1b59990]
    # The crash dump points to 0x33187e after this exact empty-callback branch.
    # Pin the completion field and invocation ABI as well as the constructors.
    if core.read(0x331817, 7) != bytes.fromhex('488b8f98000000'):
        raise ValueError('Task completion function offset changed')
    social_points = [0x1fc90, 0x20950, 0x32f0a0, 0x3a0cb30, 0x39b4570,
                     0x68c550, 0x68f910, 0x68f950, 0x68f980, getter, 0x331817,
                     0x776931c, 0xe9ad40]
    jobs = [
        ('mentions', 'native/current-mention-bridge.c', common, native_points, 'XiaoyuWechatNative', 'XiaoyuWechatMock', 2),
        ('voice', 'native/current-voice-bridge.c', voice, native_points + [0x6ebdfb0, 0x6ebf170], 'XiaoyuWechatVoice', 'XiaoyuWechatVoiceMock', 1),
        ('social', 'social-native/current-social-bridge.c', social, social_points, 'XiaoyuWechatSocial', 'XiaoyuWechatSocialMock', 3),
    ]
    compiler = ROOT / 'data/native-toolchain/zig-x86_64-windows-0.15.2/zig.exe'
    reports = []
    for kind, filename, constants, points, dll_name, mock_name, protocol in jobs:
        if args.kind and args.kind != kind:
            continue
        out = ROOT / 'data/wechat-upgrade-research/4.2.0.53' / (kind + '-candidate')
        if args.revision:
            out = out.parent / args.revision / out.name
        if (out / 'manifest.json').exists():
            raise ValueError('Refusing to overwrite a reviewed candidate; use a new revision directory')
        out.mkdir(parents=True, exist_ok=True)
        checks = [{'rva': hex(r), 'bytes': core.read(r, 32).hex()} for r in points]
        header = '\n'.join('#define ' + k + ' ' + hex(v) for k, v in constants.items())
        header += '\nstatic const struct {unsigned rva,size;unsigned char bytes[32];} checks[]={\n'
        header += ''.join('{' + c['rva'] + ',32,{' + ','.join(hex(b) for b in bytes.fromhex(c['bytes'])) + '}},\n' for c in checks) + '};\n'
        (out / 'profile.h').write_text(header)
        source = ROOT / 'integrations/wechat' / filename
        dependencies = ([source.with_name('current-mention-bridge.c'), source.with_name('current-voice-transport.h')]
                        if kind == 'voice' else [source.with_name('current-voice-transport.h')]
                        if kind == 'mentions' else [source.with_name('identity.h')])
        temp = out / 'tmp'
        temp.mkdir(exist_ok=True)
        env = dict(os.environ, TEMP=str(temp), TMP=str(temp), TMPDIR=str(temp),
                   ZIG_GLOBAL_CACHE_DIR=str(ROOT / 'data/wechat-upgrade-research/4.2.0.53/media-candidate/cache'),
                   ZIG_LOCAL_CACHE_DIR=str(out / 'local-cache'))
        for mock in [True, False]:
            dll = out / ((mock_name if mock else dll_name) + '.dll')
            subprocess.run([str(compiler), 'cc', '-shared', '-O2', '-fms-extensions',
                            *(['-DXY_OFFLINE_TEST'] if mock else []), '-target', 'x86_64-windows-gnu',
                            '-I', str(out), str(source), '-lws2_32', '-lbcrypt', '-o', str(dll)],
                           env=env, check=True, capture_output=True)
        manifest = {'version': '4.2.0.53', 'kind': kind, 'coreSha256': CORE_SHA,
                    'dllSha256': digest(out / (dll_name + '.dll')), 'sourceName': source.name,
                    'sourceSha256': digest(source), 'dependenciesSha256': {p.name: digest(p) for p in dependencies},
                    'nativeProtocol': protocol, 'constants': {k: hex(v) for k, v in constants.items()},
                    'checks': checks, 'status': 'offline-built-unvalidated', 'loaded': False,
                    'registered': False, 'abiValidated': False, 'offlineTest': False,
                    'revision': args.revision, 'taskLifecycleRequired': kind == 'social',
                    'notice': 'Requires separately reviewed DLL loading and finite real-delivery acceptance.'}
        (out / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
        mock_manifest = {**manifest, 'offlineTest': True,
                         'dllSha256': digest(out / (mock_name + '.dll'))}
        (out / 'mock-manifest.json').write_text(json.dumps(mock_manifest, indent=2) + '\n')
        reports.append({'kind': kind, 'dll': str(out / (dll_name + '.dll')),
                        'sha256': manifest['dllSha256'], 'loaded': False})
    print(json.dumps(reports))


if __name__ == '__main__':
    build()
