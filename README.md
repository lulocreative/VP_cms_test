# VitaePro website and VP CMS

The public website starts at `index.html`. The CMS starts at `admin/index.html`.

## Test on GitHub Pages

1. Upload the contents of this folder to your repo, with `index.html` and the `admin/` folder at its root.
2. In **Settings → Pages**, choose **Deploy from a branch** and select **main → / (root)**.
3. Open the URL shown by GitHub to view the website. Add `/admin/` to the end of that URL to open the editor.

GitHub Pages serves the editor as part of the site. The editor asks for the team password first (a placeholder until company sign-in replaces it).

## Publish changes to the live site

1. On GitHub, create a fine-grained personal access token (Settings → Developer settings → Personal access tokens → Fine-grained tokens). Give it access to only this repository, with **Contents: Read and write**.
2. In the CMS, click **Publish**, paste the token once and save. It is stored in that browser only.
3. Click **Publish** whenever you want your edits live. The CMS commits the changed website files to `main`, and GitHub Pages shows them about a minute later.

Edits are saved in each person's browser until they publish. Whoever publishes last sets what the live site shows, so agree who publishes. **Download site** still gives you the files as a .zip.

## Test on your computer

From this folder, run `python3 -m http.server 3000` and visit `http://localhost:3000/admin/`.
