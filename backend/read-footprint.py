import sys, json, openpyxl
from string import ascii_uppercase
from openpyxl.utils import get_column_letter

source, cached = [openpyxl.load_workbook(sys.argv[1], read_only=True, data_only=mode) for mode in (False, True)]
for sheet in ('BOM', 'Calculation', 'Sales Statewise'):
    for n, (raw, values) in enumerate(zip(source[sheet].rows, cached[sheet].values, strict=True), 1):
        data, formulas = {}, {}
        for i, (cell, value) in enumerate(zip(raw, values), 1):
            key = get_column_letter(i)
            if cell.data_type == 'f':
                formulas[key] = getattr(cell.value, 'text', cell.value)
            if value is not None:
                data[key] = value
        if data or formulas:
            print(json.dumps([sheet,n,data,formulas], default=str))
