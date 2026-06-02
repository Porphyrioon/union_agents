import os
os.environ['DATABASE_URL'] = 'postgresql://postgres:postgres@localhost:5432/orchestrator'
from orchestrator.main import app
import uvicorn
uvicorn.run(app, host='127.0.0.1', port=8000, log_level='info')
