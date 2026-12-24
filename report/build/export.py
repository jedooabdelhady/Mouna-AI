"""Opens the .docx in Word, fills in the contents and lists, saves it, and exports the PDF."""
import pathlib, win32com.client as w
d = pathlib.Path(__file__).with_name('Mouna-AI-Project-I-Report.docx').resolve()
app = w.DispatchEx('Word.Application'); app.Visible = False; app.DisplayAlerts = 0
try:
    doc = app.Documents.Open(str(d))
    doc.Fields.Update()
    for _ in range(2):
        for t in list(doc.TablesOfContents) + list(doc.TablesOfFigures): t.Update()
    doc.Save(); doc.ExportAsFixedFormat(str(d.with_suffix('.pdf')), 17, CreateBookmarks=1); print('pages', doc.ComputeStatistics(2), 'toc', doc.TablesOfContents.Count, 'tof', doc.TablesOfFigures.Count); doc.Close(False)
finally: app.Quit()
