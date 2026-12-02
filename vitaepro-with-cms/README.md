# VitaePro website and Folio CMS

The public website starts at `index.html`. The CMS starts at `admin/index.html`.

## Test on GitHub Pages

1. Upload the contents of this folder to your repo, with `index.html` and the `admin/` folder at its root.
2. In **Settings → Pages**, choose **Deploy from a branch** and select **main → / (root)**.
3. Open the URL shown by GitHub to view the website. Add `/admin/` to the end of that URL to open the editor.

GitHub Pages serves the editor as part of the site. Each browser has its own workspace. Saving there only affects that browser. To publish changes, use **Export website**, unzip the download, and commit the exported website files at the repository root. Keep the `admin/` folder in place for future edits.

## Test on your computer

From this folder, run `python3 -m http.server 3000` and visit `http://localhost:3000/admin/`.
