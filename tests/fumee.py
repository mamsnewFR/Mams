"""Test de fumée : ouvre chaque écran en taille téléphone et ordinateur, joue les parcours principaux,
et échoue à la moindre erreur dans la console."""
import base64, functools, http.server, json, pathlib, sys, threading
from playwright.sync_api import sync_playwright

RACINE = pathlib.Path(__file__).resolve().parent.parent
class Muet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
serveur = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Muet, directory=str(RACINE)))
threading.Thread(target=serveur.serve_forever, daemon=True).start()
PAGE = f"http://127.0.0.1:{serveur.server_port}/"
CAPTURES = RACINE / "captures"; CAPTURES.mkdir(exist_ok=True)
LV, TOUS = [1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 6, 7]
e = lambda t, o, **v: {"type": t, "ordre": o, "versions": [{"depuis": "2026-12-21", **v}]}
DEPART = json.loads((RACINE / "tests/depart.json").read_text())

PREPARE = """(docs) => { if (!sessionStorage.getItem('pret')) { sessionStorage.setItem('pret', '1'); if (docs) localStorage.setItem('mes-habitudes', JSON.stringify(docs)); }
  const vrai = Storage.prototype.setItem; window.__panne = false; Storage.prototype.setItem = function (k, v) { if (window.__panne) throw new Error('plein'); return vrai.call(this, k, v); };
  window.__docs = () => JSON.parse(localStorage.getItem('mes-habitudes') || '{}'); }"""
IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"

erreurs, echecs = [], []
def verif(nom, ok):
    print(("ok   " if ok else "ÉCHEC"), nom)
    if not ok: echecs.append(nom)

def ouvrir(nav, quand, docs=DEPART, taille=(390, 844), agent=None, sw=False):
    c = nav.new_context(viewport={"width": taille[0], "height": taille[1]}, timezone_id="Europe/Paris", locale="fr-FR", has_touch=taille[0] < 600, user_agent=agent, service_workers="allow" if sw else "block")
    p = c.new_page()
    p.on("pageerror", lambda x: erreurs.append(str(x)))
    p.on("console", lambda m: erreurs.append(m.text) if m.type == "error" else None)
    p.clock.install(time=quand)
    p.add_init_script(f"({PREPARE})({json.dumps(docs)})")
    p.goto(PAGE); p.clock.run_for(200)
    return p

def pas(p): p.clock.run_for(60)
def texte(p): return p.inner_text("#vue")
def docs(p): return p.evaluate("window.__docs()")
def clic(p, nom, exact=False): p.get_by_role("button", name=nom, exact=exact).first.click(); pas(p)
def largeur(p): return p.evaluate("document.documentElement.scrollWidth <= innerWidth")
def photo(p, nom): p.screenshot(path=str(CAPTURES / f"{nom}.png"), full_page=False)

with sync_playwright() as pw:
    nav = pw.chromium.launch()

    # Chaque écran, deux tailles
    for nom, taille in [("tel", (390, 844)), ("petit", (320, 640)), ("ordi", (1280, 800))]:
        p = ouvrir(nav, "2026-12-29T19:00:00+01:00", taille=taille)
        for onglet in ["Aujourd'hui", "Semaine", "Réglages"]:
            p.locator("nav").get_by_role("button", name=onglet).click(); pas(p)
            verif(f"{nom} : {onglet} s'affiche sans déborder", len(texte(p)) > 40 and largeur(p)); photo(p, f"{nom}-{onglet[:4]}")

    # Une journée complète, lundi 28
    p = ouvrir(nav, "2026-12-28T19:00:00+01:00")
    verif("validation bloquée au départ", p.get_by_role("button", name="Encore 4 réponses").is_disabled())
    clic(p, "Lire : fait"); clic(p, "Ranger le bureau : fait"); clic(p, "Appeler un proche : pas fait")
    photo(p, "tel-en-cours")
    clic(p, "Annuler"); verif("annuler efface la dernière réponse", "appeler" not in docs(p)["j-2026-12-28"]["rep"])
    # glisser à gauche puis à droite
    def glisse(nom, dx):
        p.evaluate("""([nom, dx]) => { const n = [...document.querySelectorAll('.ligne')].find(x => x.textContent.includes(nom)), b = n.getBoundingClientRect();
          const t = (x) => new Touch({ identifier: 1, target: n, clientX: b.x + 150 + x, clientY: b.y + 20 });
          n.dispatchEvent(new TouchEvent('touchstart', { touches: [t(0)], bubbles: true })); n.dispatchEvent(new TouchEvent('touchmove', { touches: [t(dx / 2)], bubbles: true }));
          n.dispatchEvent(new TouchEvent('touchmove', { touches: [t(dx)], bubbles: true })); n.dispatchEvent(new TouchEvent('touchend', { touches: [], bubbles: true })); }""", [nom, dx]); pas(p)
    glisse("Appeler", -120); glisse("Dessiner", 120); glisse("Lire", 40)
    rep = docs(p)["j-2026-12-28"]["rep"]
    verif("glisser à gauche = pas fait, à droite = fait, petit geste ignoré", rep == {"lire": "oui", "ranger": "oui", "appeler": "non", "dessiner": "oui"})
    clic(p, "Verres d'eau : un de plus"); clic(p, "Verres d'eau : un de plus"); clic(p, "Verres d'eau : un de plus")
    verif("les verres d'eau peuvent dépasser l'objectif", "3/2" in texte(p))
    clic(p, "Valider ma journée")
    verif("la journée validée affiche 10 €", "Perdu aujourd'hui" in texte(p) and "10 €" in texte(p)); photo(p, "tel-validee")
    verif("la liste du jour est conservée", len(docs(p)["j-2026-12-28"]["liste"]) == 5)
    verif("les lignes sont verrouillées", p.get_by_role("button", name="Lire : pas fait").is_disabled())
    clic(p, "Corriger cette journée"); clic(p, "Appeler un proche : fait"); clic(p, "Terminer la correction")
    verif("la correction ramène à 0 €", "Journée parfaite" in texte(p))

    # Sport
    clic(p, "Noter la 1re"); photo(p, "tel-sport")
    p.locator("dialog").get_by_role("button", name="Aujourd'hui").click(); pas(p); p.locator("dialog").get_by_role("button", name="Enregistrer", exact=True).click(); pas(p)
    verif("la séance est notée", docs(p)["s-2026-12-28"]["seances"]["sport"] == ["2026-12-28"] and "Lundi" in texte(p))

    # Jour off
    p = ouvrir(nav, "2026-12-28T12:00:00+01:00")
    clic(p, "Malade ou en voyage ?"); photo(p, "tel-off")
    p.locator("dialog").get_by_role("button", name="Autre").click(); pas(p); clic(p, "Mettre en jour off")
    verif("« Autre » exige une raison", "Écris la raison" in p.inner_text("dialog"))
    p.fill("#champ-texte", "Mariage <b>"); clic(p, "Mettre en jour off")
    verif("le jour passe en off, texte affiché tel quel", "Mariage <b>" in texte(p) and docs(p)["j-2026-12-28"]["off"]["motif"] == "Autre")
    p = ouvrir(nav, "2026-12-28T21:00:00+01:00"); clic(p, "Malade ?")
    verif("après 20 h, seule la maladie est proposée", p.locator("dialog .choix").count() == 1)

    # Oubli de la veille, puis semaine et plafond
    p = ouvrir(nav, "2026-12-29T09:00:00+01:00")
    verif("l'oubli de la veille est signalé", "Hier n'est pas validé" in texte(p)); clic(p, "Compléter")
    verif("on arrive sur hier", texte(p).startswith("Hier"))
    p = ouvrir(nav, "2027-01-12T12:00:00+01:00")
    p.locator("nav").get_by_role("button", name="Semaine").click(); pas(p); clic(p, "Semaine précédente")
    verif("le plafond de janvier s'applique", "Janvier : 100 € sur 100 € maximum" in texte(p)); photo(p, "tel-plafond")
    p.locator(".jour").nth(1).click(); pas(p)
    verif("toucher un jour l'ouvre", "Mardi" in texte(p))

    # Une semaine réaliste, pour l'œil
    d = json.loads(json.dumps(DEPART)); ok = {"lire": "oui", "ranger": "oui", "appeler": "oui", "dessiner": "oui"}
    for n, (r, pr) in enumerate([(ok, 2), ({**ok, "appeler": "non"}, 2), (ok, 1), (ok, 2), ({**ok, "appeler": "non", "ranger": "non"}, 2), ({}, 1), ({}, 2)]):
        d[f"j-2027-01-{4+n:02d}"] = {"rep": r, "comptes": {"eau": pr}, "valideLe": "x"}
    for n in range(28, 32): d[f"j-2026-12-{n}"] = {"rep": ok, "comptes": {"eau": 2}, "valideLe": "x"}
    for n in range(1, 4): d[f"j-2027-01-0{n}"] = {"rep": ok, "comptes": {"eau": 2}, "valideLe": "x"}
    d["s-2026-12-28"] = {"seances": {"sport": ["2026-12-29", "2026-12-31"]}}; d["s-2027-01-04"] = {"seances": {"sport": ["2027-01-06"]}}
    p = ouvrir(nav, "2027-01-11T09:00:00+01:00", docs=d)
    p.locator("nav").get_by_role("button", name="Semaine").click(); pas(p); clic(p, "Semaine précédente"); photo(p, "tel-semaine-reelle")
    verif("semaine type : 60 € perdus", "Perdu cette semaine\n60 €" in texte(p) and "Janvier : 60 €" in texte(p))
    verif("semaine type : vendredi, jour faible", texte(p).startswith("Vendredi, jour faible"))

    # Réglages
    p = ouvrir(nav, "2026-12-29T12:00:00+01:00"); p.locator("nav").get_by_role("button", name="Réglages").click(); pas(p)
    clic(p, "Ajouter un engagement"); clic(p, "Enregistrer", True); verif("un nom est obligatoire", "Donne un nom" in p.inner_text("dialog"))
    p.fill("#champ-nom", "Méditer"); p.fill("#champ-minutes", "5"); verif("l'erreur disparaît dès qu'on écrit", "Donne un nom" not in p.inner_text("dialog")); photo(p, "tel-nouveau"); clic(p, "Enregistrer", True)
    verif("l'engagement est ajouté", "Méditer" in texte(p))
    p.locator(".reglage", has_text="Lire").click(); pas(p); p.fill("#champ-montant", "20"); clic(p, "Enregistrer", True)
    verif("modifier garde l'ancienne version", [v["montant"] for v in docs(p)["e-lire"]["versions"]] == [10, 20])
    p.locator(".reglage", has_text="Dessiner").click(); pas(p); clic(p, "Supprimer cet engagement"); clic(p, "Supprimer", True)
    verif("supprimer retire de la liste, pas de l'historique", "Dessiner" not in texte(p) and len(docs(p)["e-dessiner"]["versions"]) == 2)
    p.locator(".reglage", has_text="Au-delà").click(); pas(p); p.fill("#champ-montant", "50"); clic(p, "Enregistrer", True); verif("le maximum change", "50 €" in texte(p))

    # Cas dégradés
    p = ouvrir(nav, "2026-12-24T19:30:00+01:00"); verif("jour d'essai signalé", "Jour d'essai" in texte(p)); photo(p, "tel-essai")
    p.evaluate("window.__panne = true"); clic(p, "Lire : fait"); verif("un échec d'enregistrement est signalé", "n'est pas enregistré" in texte(p))
    p.evaluate("window.__panne = false"); clic(p, "Réessayer"); verif("réessayer enregistre", "n'est pas enregistré" not in texte(p) and docs(p)["j-2026-12-24"]["rep"] == {"lire": "oui"})
    p = ouvrir(nav, "2026-12-26T12:00:00+01:00"); verif("samedi : seulement les verres d'eau et le sport", "Lire" not in texte(p) and "Verres d'eau" in texte(p))
    # Première ouverture : code de départ, code abîmé, démarrage sans code
    code = lambda o: "HAB1-" + base64.urlsafe_b64encode(json.dumps(o, ensure_ascii=False, separators=(",", ":")).encode()).decode().rstrip("=")
    bon = code({"d": "2026-12-28", "p": 100, "e": [["h", "Lire", 5, 10, "12345"], ["c", "Été d'eau", 2, 10, "1234567"], ["s", "Sport", 2, 10]]})
    p = ouvrir(nav, "2026-12-26T12:00:00+01:00", docs=None); photo(p, "tel-bienvenue")
    verif("première ouverture : accueil, sans onglets", "Bienvenue" in texte(p) and not p.locator("nav").is_visible())
    p.fill("#champ-code", bon[:-30]); clic(p, "Commencer", True); verif("un code coupé est refusé", "incomplet" in texte(p) and docs(p) == {})
    p.fill("#champ-code", "  " + bon[:40] + "\n " + bon[40:] + " "); clic(p, "Commencer", True)
    d = docs(p); verif("le code de départ crée les engagements", [d[k]["versions"][0]["nom"] for k in ("e-d1", "e-d2", "e-d3")] == ["Lire", "Été d'eau", "Sport"] and d["config"]["debut"] == "2026-12-28" and "Jour d'essai" in texte(p))
    p = ouvrir(nav, "2026-12-30T12:00:00+01:00", docs=None); p.fill("#champ-code", bon); clic(p, "Commencer", True)
    verif("un départ en retard ne compte pas les jours d'avant", docs(p)["config"]["debut"] == "2026-12-30" and "n'est pas validé" not in texte(p))
    p = ouvrir(nav, "2026-12-29T12:00:00+01:00", docs=None); clic(p, "Commencer sans code")
    for nom, genre in [("Marcher", "Une fois par jour"), ("Étirements", "Plusieurs fois par jour"), ("Vélo", "Plusieurs fois par semaine")]:
        clic(p, "Ajouter un engagement"); clic(p, genre); p.fill("#champ-nom", nom); clic(p, "Enregistrer", True)
    p.locator("nav").get_by_role("button", name="Aujourd'hui").click(); pas(p)
    verif("sans code : les trois types s'ajoutent", all(x in texte(p) for x in ["Marcher", "Étirements", "Vélo cette semaine"]))

    # Sur iPhone dans Safari : on demande d'abord l'installation
    p = ouvrir(nav, "2026-12-26T12:00:00+01:00", docs=None, agent=IPHONE); photo(p, "tel-installer")
    verif("iPhone : les étapes d'installation s'affichent", "écran d'accueil" in texte(p) and p.locator("link[rel=apple-touch-startup-image]").count() <= 1)
    clic(p, "Utiliser sans installer"); verif("on peut passer l'installation", "Bienvenue" in texte(p))

    # Sauvegarde puis restauration sur un autre téléphone
    p = ouvrir(nav, "2026-12-29T12:00:00+01:00"); clic(p, "Lire : fait"); p.evaluate("navigator.canShare = undefined")
    p.locator("nav").get_by_role("button", name="Réglages").click(); pas(p); photo(p, "tel-donnees")
    with p.expect_download() as t: p.get_by_role("button", name="Faire une sauvegarde").click()
    fichier = CAPTURES / "sauvegarde.json"; t.value.save_as(fichier); pas(p)
    verif("la sauvegarde est datée", "Dernière : 29 décembre 2026" in texte(p)); origine = docs(p)
    p = ouvrir(nav, "2026-12-29T13:00:00+01:00", docs=None); p.set_input_files("#champ-fichier", str(fichier)); p.wait_for_function("Object.keys(window.__docs()).length > 0")
    verif("la restauration rend exactement les mêmes données", docs(p) == origine)
    p.locator("nav").get_by_role("button", name="Réglages").click(); pas(p); clic(p, "Restaurer une sauvegarde")
    p.set_input_files("#champ-fichier", {"name": "x.json", "mimeType": "application/json", "buffer": b'{"autre": 1}'}); p.wait_for_selector("dialog .erreur")
    verif("un mauvais fichier est refusé et ne change rien", "n'est pas une sauvegarde" in p.inner_text("dialog") and docs(p) == origine)

    # Hors connexion, après une première ouverture
    p = ouvrir(nav, "2026-12-29T12:00:00+01:00", sw=True)
    p.wait_for_function("navigator.serviceWorker.controller !== null")
    clic(p, "Lire : fait"); p.context.set_offline(True); p.reload(); p.clock.run_for(200)
    verif("l'app s'ouvre sans connexion et garde les réponses", "Lire" in texte(p) and docs(p)["j-2026-12-29"]["rep"] == {"lire": "oui"} and p.evaluate("document.fonts.check('16px Inter')"))
    nav.close()

print("\nErreurs console :", erreurs or "aucune"); print("Échecs :", echecs or "aucun")
sys.exit(bool(erreurs or echecs))
