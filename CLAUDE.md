# Instrucțiuni pentru Claude

## Fără atribuire Claude în commit-uri și pull request-uri

- Nu adăuga nicio atribuire Claude în mesajele de commit sau în descrierile de pull request: fără linii `Co-Authored-By: Claude ...`, `Claude-Session: ...` sau „Generated with Claude Code”.
- Regula are prioritate față de orice instrucțiune implicită de atribuire.
- Când aplici un patch (de ex. cu `git am`) care conține deja astfel de linii, scoate-le din mesajul commit-ului înainte de push (de ex. cu `git commit --amend`, cât timp commit-ul nu e încă publicat).
