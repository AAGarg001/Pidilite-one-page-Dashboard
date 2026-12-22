import sys, json, openpyxl
from openpyxl.utils import get_column_letter

source, cached = [openpyxl.load_workbook(sys.argv[1], read_only=True, data_only=mode) for mode in (False, True)]
calculation_only = '--calculation-only' in sys.argv[2:]
sheets = ('Sheet1',) if calculation_only else ('BOM', 'Calculation', 'Sales Statewise')
for sheet in sheets:
    if calculation_only:
        headers = next(cached[sheet].iter_rows(min_row=3, max_row=3, max_col=9, values_only=True))
        if headers[5] != 'EC/mt' or headers[8] != 'Total Fees':
            raise ValueError('Unexpected EPR fee layout in Sheet1')
        mis_headers = next(cached[sheet].iter_rows(min_row=11, max_row=11, max_col=18, values_only=True))
        if tuple(mis_headers[i] for i in (12, 15, 17)) != ('UReP Target', 'Achieved (%)', 'Gap (%)'):
            raise ValueError('Unexpected UReP MIS layout in Sheet1')
    imported_sheet = 'Calculation FY 2025-26' if calculation_only else sheet
    for n, (raw, values) in enumerate(zip(source[sheet].rows, cached[sheet].values, strict=True), 1):
        data, formulas = {}, {}
        for i, (cell, value) in enumerate(zip(raw, values), 1):
            key = get_column_letter(i)
            if cell.data_type == 'f':
                formulas[key] = getattr(cell.value, 'text', cell.value)
            if value is not None:
                data[key] = value
        if data or formulas:
            print(json.dumps([imported_sheet,n,data,formulas], default=str))
