# FastAPI Backend

Installation:

```powershell
..\.venv\Scripts\python.exe -m pip install -r requirements.txt
..\.venv\Scripts\uvicorn app:app --reload --port 8000
```

The API is available at `http://localhost:8000/api/v1`, and the interactive documentation is available at `http://localhost:8000/api/v1/docs`.

SQLite data, uploaded images, and exports are stored in `backend/data/` (ignored by Git).
