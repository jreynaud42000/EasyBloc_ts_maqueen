# -*- mode: python ; coding: utf-8 -*-


a = Analysis(
    ['app.py'],
    pathex=[],
    binaries=[],
    datas=[('index.html', '.'), ('multi.html', '.'), ('un.js', '.'), ('deux.js', '.'), ('trois.js', '.'), ('ia.js', '.'), ('musiques-mp3.js', '.'), ('ia-son-immediat.js', '.'), ('ia-immediat.js', '.'), ('tuto.js', '.'), ('bandeau.js', '.'), ('montage.js', '.'), ('pergola-3d.js', '.'), ('portail-3d.js', '.'), ('porte-3d.js', '.'), ('maquettes-3d.js', '.'), ('kitronik-3d.js', '.'), ('piste-echelle.js', '.'), ('piste-3d.js', '.'), ('reseau-vue.js', '.'), ('scene.js', '.'), ('reseau.css', '.'), ('modules-dessins.js', '.'), ('langue.js', '.'), ('langue-en.js', '.'), ('icones.js', '.'), ('aide', 'aide'), ('exercices.js', '.'), ('exercices.json', '.'), ('firmware.hex', '.'), ('logo.png', '.'), ('logo_ts.png', '.'), ('logo_ts_blanc.png', '.'), ('readme.txt', '.'), ('lib', 'lib'), ('seances.js', '.'), ('en-classe.js', '.'), ('maqueenlite.png', '.')],
    hiddenimports=[],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[],
    noarchive=False,
    optimize=0,
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.datas,
    [],
    name='MicrobitEasybloc_Mode_complet',   # nom demande par l'utilisateur (dec. 2026), distinct de l'editeur micro:bit
    version='version_info.txt',
    icon='icone.ico',   # carte micro:bit sur un robot (outils/icone/creer_icone.py, variante C, nov. 2026)
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
)
