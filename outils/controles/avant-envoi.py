"""avant-envoi.py : contrôles automatiques avant un envoi sur GitHub (déc. 2026), utilisés par l'agent relecture-avant-envoi.

    python outils/controles/avant-envoi.py              avant l'envoi
    python outils/controles/avant-envoi.py --en-ligne   après l'envoi : compare aussi le site public à la version validée

Lecture seule : aucun fichier modifié, rien d'envoyé, l'exe n'est pas lancé. « ERREUR » = ne pas envoyer en l'état ;
« A VOIR » = à juger. Code de sortie 1 s'il y a au moins une ERREUR.
"""
import ast
import io
import json
import os
import re
import subprocess
import sys
import tarfile
import urllib.request
from concurrent.futures import ThreadPoolExecutor

sys.stdout.reconfigure(encoding='utf-8')
RACINE = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
os.chdir(RACINE)
EXE = 'dist/MicrobitEasybloc_Mode_complet.exe'
SITE = 'https://jreynaud42000.github.io/EasyBloc_ts_maqueen/'
erreurs = 0


def bilan(niveau, titre, liste):
    global erreurs
    liste = list(liste)
    if niveau == 'ERREUR':
        erreurs += len(liste)
    print(f"{niveau if liste else 'ok'} : {titre} ({len(liste)})")
    for x in liste[:30]:
        print('    -', x)
    if len(liste) > 30:
        print(f'    ... et {len(liste) - 30} autres')


def git(*args, texte=True):
    r = subprocess.run(['git', '-c', 'core.quotepath=off', '-c', 'core.autocrlf=false', *args], capture_output=True, check=True)
    return r.stdout.decode('utf-8', 'replace') if texte else r.stdout


def lignes(t):
    return [x for x in t.splitlines() if x.strip()]


# Contenu exact de la version validée (HEAD), en mémoire
validee = {}
with tarfile.open(fileobj=io.BytesIO(git('archive', 'HEAD', texte=False))) as t:
    for m in t.getmembers():
        if m.isfile():
            validee[m.name] = t.extractfile(m).read()

print('== Git ==')
print('version :', git('log', '-1', '--format=%h %s').strip())
bilan('ERREUR', 'modification pas encore validée', lignes(git('status', '--short')))
bilan('A VOIR', 'validation à envoyer (branche main, dépôt github, dernier état connu)', lignes(git('log', '--format=%h %s', 'github/main..HEAD')))
bilan('ERREUR', 'validation présente sur GitHub mais absente ici', lignes(git('log', '--format=%h %s', 'HEAD..github/main')))
change = lignes(git('diff', '--name-only', 'github/main', 'HEAD'))

print('\n== Fichiers ==')
copies = {n[9:]: c for n, c in validee.items() if n.startswith('site_web/')}
bilan('ERREUR', 'copie de site_web différente du fichier d\'origine (comparer les deux avant de recopier)', [n for n, c in copies.items() if n in validee and validee[n] != c])
donnees = [(a, b) for a, b in re.findall(r"\('([^']+)',\s*'([^']+)'\)", open('app.spec', encoding='utf-8').read()) if not a.startswith('dist')]
livres = [n for n in validee if any(n == a or n.startswith(a + '/') for a, _ in donnees)]
bilan('A VOIR', 'fichier livré dans l\'exe mais absent du site', [n for n in livres if n not in copies and n != 'logo.png'])   # logo.png : ancien logo, plus affiché
bilan('ERREUR', 'fichier cité dans app.spec mais absent de Git', [a for a, _ in donnees if not any(n == a or n.startswith(a + '/') for n in validee)])


def syntaxe(n):
    if n.endswith('.json'):
        try:
            json.loads(validee[n].decode('utf-8-sig'))
        except ValueError as e:
            return f'{n} : {e}'
    elif n.endswith('.py'):
        try:
            ast.parse(validee[n])
        except SyntaxError as e:
            return f'{n} : {e}'
    else:
        r = subprocess.run(['node', '--check', '--input-type=commonjs', '-'], input=validee[n], capture_output=True)
        if r.returncode:   # module ES (import / export) : deuxieme essai
            r = subprocess.run(['node', '--check', '--input-type=module', '-'], input=validee[n], capture_output=True)
        if r.returncode:
            return n + ' : ' + ' '.join(r.stderr.decode('utf-8', 'replace').split('\n')[:5])[:200]
    return None


code = [n for n in validee if n.endswith(('.js', '.json', '.py')) and not n.startswith(('site_web/', 'lib/'))]
with ThreadPoolExecutor(6) as p:
    bilan('ERREUR', 'erreur de syntaxe', [x for x in p.map(syntaxe, code) if x])
adresse = re.compile(rb'[\w.+-]+@(?!example\.|noreply)[\w-]+\.[a-z]{2,}', re.I)
secret = re.compile(rb'(ghp_\w{20,}|github_pat_\w{20,}|sk-[\w-]{20,}|AKIA[A-Z0-9]{16}|BEGIN [A-Z ]*PRIVATE KEY)')
textes = [n for n in change if n in validee and not n.startswith('lib/') and b'\0' not in validee[n][:4000]]
bilan('ERREUR', 'clé ou mot de passe probable dans un fichier à envoyer', [n for n in textes if secret.search(validee[n])])
bilan('ERREUR', 'clé ou mot de passe probable dans l\'historique à envoyer, même retiré depuis',
      ['git log -p github/main..HEAD'] if secret.search(git('log', '-p', 'github/main..HEAD', texte=False)) else [])
bilan('A VOIR', 'adresse électronique dans un fichier à envoyer', [n for n in textes if adresse.search(validee[n])])
bilan('A VOIR', 'fichier de plus de 5 Mo à envoyer', [f'{n} ({len(validee[n]) / 1e6:.1f} Mo)' for n in change if len(validee.get(n, b'')) > 5e6])

print('\n== Exe ==')
if not os.path.exists(EXE):
    bilan('A VOIR', 'exe absent', [EXE])
else:
    try:
        from PyInstaller.archive.readers import CArchiveReader
        a = CArchiveReader(EXE)
        dans = {n.replace('\\', '/'): n for n in a.toc}
        # app.py est compilé dans l'exe : seule sa date peut être comparée
        bilan('A VOIR', f'fichier de l\'exe différent de la version validée, sur {len(livres)} (à reconstruire ?)',
              [n for n in livres if n not in dans or a.extract(dans[n]) != validee[n]])
        date = int(git('log', '-1', '--format=%ct', '--', 'app.py', 'classe.py', 'app.spec') or 0)
        bilan('A VOIR', 'programme Python validé après la fabrication de l\'exe', ['app.py, classe.py ou app.spec'] if date > os.path.getmtime(EXE) else [])
    except ImportError:
        bilan('A VOIR', 'exe non contrôlé', ['PyInstaller absent de ce Python'])

print('\n== Contenu (controle.js) ==')
r = subprocess.run(['node', 'outils/controles/controle.js', 'depuis=github/main'], capture_output=True)
sortie = r.stdout.decode('utf-8', 'replace')
garder = False
for x in sortie.splitlines():
    if not x.startswith('    '):
        garder = x.startswith('ERREUR')   # le détail des erreurs, le titre seul pour « A VOIR »
        if x.startswith(('==', 'ERREUR', 'A VOIR')):
            print(x)
    elif garder:
        print(x)
if r.returncode:
    n = re.search(r'(\d+) erreur\(s\)\.\s*$', sortie)
    erreurs += int(n[1]) if n else 1
    print('    détail : node outils/controles/controle.js tout depuis=github/main')

print('\n== Simulateur et montage (controle-simulateur.js) ==')
r = subprocess.run(['node', 'outils/controles/controle-simulateur.js'], capture_output=True)
if r.returncode:
    erreurs += 1
print('ERREUR : voir node outils/controles/controle-simulateur.js' if r.returncode else 'ok')

if '--en-ligne' in sys.argv:
    print('\n== Site public ==')
    sha = git('rev-parse', 'HEAD').strip()

    def compare(n):
        try:
            with urllib.request.urlopen(SITE + urllib.request.quote(n) + '?v=' + sha, timeout=20) as r:
                return None if r.read() == copies[n] else n
        except OSError as e:
            return f'{n} : {e}'
    with ThreadPoolExecutor(12) as p:
        bilan('ERREUR', f'fichier en ligne différent de la version validée, sur {len(copies)}', [x for x in p.map(compare, copies) if x])

print(f'\n{erreurs} erreur(s).')
sys.exit(1 if erreurs else 0)
