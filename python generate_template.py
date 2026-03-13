#!/usr/bin/env python3
import os
import sys
import shutil
import json
import argparse
from datetime import datetime

def main():
    parser = argparse.ArgumentParser(description="Génère la structure d'un nouveau template pour WIC-STORE")
    parser.add_argument("--name", required=True, help="Nom unique du template (ex: mon-cafe)")
    parser.add_argument("--display-name", required=True, help="Nom affiché (ex: Mon Café)")
    parser.add_argument("--category-id", type=int, required=True, help="ID de la catégorie (1=restaurant, 2=café, etc.)")
    parser.add_argument("--source", required=True, help="Chemin vers le dossier contenant le template (HTML, CSS, images)")
    parser.add_argument("--project", required=True, help="Chemin racine du projet frontend (WIC-STORE-FRONTEND)")
    parser.add_argument("--preview-image", default="/templates/placeholder.jpg", help="Chemin vers l'image de preview (sera copiée)")
    parser.add_argument("--description", default="", help="Description du template")
    parser.add_argument("--author", default="WIC-STORE", help="Auteur")
    parser.add_argument("--version", default="1.0.0", help="Version")
    args = parser.parse_args()

    # Vérification des chemins
    if not os.path.isdir(args.source):
        print(f"Erreur : le dossier source '{args.source}' n'existe pas.")
        sys.exit(1)
    if not os.path.isdir(args.project):
        print(f"Erreur : le dossier projet '{args.project}' n'existe pas.")
        sys.exit(1)

    # Création du dossier de destination pour les fichiers statiques
    dest_dir = os.path.join(args.project, "public", "templates", args.name)
    os.makedirs(dest_dir, exist_ok=True)
    os.makedirs(os.path.join(dest_dir, "css"), exist_ok=True)
    os.makedirs(os.path.join(dest_dir, "js"), exist_ok=True)
    os.makedirs(os.path.join(dest_dir, "images"), exist_ok=True)

    # Copie des fichiers (exemple : tout ce qui est dans source/assets ou source/css...)
    # On peut affiner selon la structure réelle
    for root, dirs, files in os.walk(args.source):
        for file in files:
            if file.endswith(".css"):
                shutil.copy2(os.path.join(root, file), os.path.join(dest_dir, "css", file))
            elif file.endswith(".js"):
                shutil.copy2(os.path.join(root, file), os.path.join(dest_dir, "js", file))
            elif file.lower().endswith((".jpg", ".jpeg", ".png", ".gif", ".svg", ".webp")):
                shutil.copy2(os.path.join(root, file), os.path.join(dest_dir, "images", file))

    print(f"✅ Fichiers statiques copiés dans {dest_dir}")

    # Génération du json_config (squelette de base)
    json_config = {
        "metadata": {
            "name": args.display_name,
            "version": args.version
        },
        "pages": {
            "home": {
                "sections": [
                    {
                        "type": "HeroSection",
                        "props": {
                            "title": "{{store.name}}",
                            "subtitle": "{{store.slogan}}",
                            "image": "{{store.hero_image}}"
                        }
                    }
                ]
            }
        },
        "styles": [
            f"/templates/{args.name}/css/style.css"  # À adapter selon les fichiers copiés
        ],
        "settings": {
            "colors": {
                "primary": "#E07A5F",
                "secondary": "#3D405B"
            }
        },
        "components": ["HeroSection"]  # Liste à compléter manuellement
    }

    # Génération du demo_data (exemple minimal)
    demo_data = {
        "store": {
            "name": "Mon Commerce",
            "slogan": "Le meilleur du coin",
            "phone": "00 000 000",
            "email": "contact@example.com",
            "address": "Adresse exemple",
            "hero_image": f"/templates/{args.name}/images/hero.jpg",
            "logo_url": f"/templates/{args.name}/images/logo.png"
        }
    }

    # Sauvegarde des fichiers JSON (optionnel)
    with open(os.path.join(dest_dir, "json_config.json"), "w") as f:
        json.dump(json_config, f, indent=2)
    with open(os.path.join(dest_dir, "demo_data.json"), "w") as f:
        json.dump(demo_data, f, indent=2)

    print("✅ Fichiers JSON de configuration générés (à adapter manuellement)")

    # Génération de la requête SQL
    # Échappement des guillemets simples
    def escape_json(obj):
        return json.dumps(obj).replace("'", "''")

    sql = f"""
INSERT INTO templates (
  id, name, display_name, description, category_id, template_key, price,
  is_premium, is_featured, is_active, preview_image, json_config, demo_data,
  version, author, tags, features
) VALUES (
  UUID(),
  '{args.name}',
  '{args.display_name}',
  '{args.description}',
  {args.category_id},
  '{args.name}',
  0.00,
  false,
  true,
  true,
  '{args.preview_image}',
  '{escape_json(json_config)}',
  '{escape_json(demo_data)}',
  '{args.version}',
  '{args.author}',
  '["template"]',
  '[]'
);
"""
    sql_file = os.path.join(args.project, f"insert_{args.name}.sql")
    with open(sql_file, "w") as f:
        f.write(sql)

    print(f"✅ Requête SQL générée dans {sql_file}")
    print("\n⚠️  Attention : vous devez maintenant :")
    print("1. Créer les composants React pour chaque section dans components/templates/sections/")
    print("2. Adapter le json_config (sections, props, variables) pour correspondre au design réel")
    print("3. Compléter demo_data avec des exemples concrets")
    print("4. Vérifier les chemins des fichiers statiques (styles, images)")
    print("5. Exécuter la requête SQL dans votre base de données\n")

if __name__ == "__main__":
    main()