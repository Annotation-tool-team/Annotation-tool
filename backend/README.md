# Backend FastAPI

Installation :

```powershell
..\.venv\Scripts\python.exe -m pip install -r requirements.txt
..\.venv\Scripts\uvicorn app:app --reload --port 8000
```

L'API est disponible sous `http://localhost:8000/api/v1` et la documentation interactive sous `http://localhost:8000/api/v1/docs`.

Les données SQLite, images téléversées et exports sont stockés dans `backend/data/` (ignoré par Git).
