"""Reutiliza las regresiones originales sin alterar sus criterios ni fuentes."""
from pathlib import Path
r=Path(__file__).resolve().parent
source=(r/'modulo03_concurrencia.py').read_text(encoding='utf-8').replace('modulo03_resultados.json','modulo03a_regresiones_resultados.json')
exec(compile(source,str(r/'modulo03_concurrencia.py'),'exec'),{'__file__':str(r/'modulo03_concurrencia.py'),'__name__':'__main__'})
