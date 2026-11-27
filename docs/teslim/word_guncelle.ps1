# Word ile içindekileri ve alanları günceller, sayfa sayısını yazar, isteğe bağlı PDF üretir.
#   powershell -File docs/teslim/word_guncelle.ps1 <docx> [pdf]
param([string]$Docx, [string]$Pdf = "")
$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0
try {
    $belge = $word.Documents.Open((Resolve-Path $Docx).Path)
    foreach ($t in $belge.TablesOfContents) { $t.Update() }
    $belge.Fields.Update() | Out-Null
    foreach ($t in $belge.TablesOfContents) { $t.Update() }
    $belge.Repaginate()
    $sayfa = $belge.ComputeStatistics(2)  # wdStatisticPages
    $belge.Save()
    if ($Pdf) { $belge.ExportAsFixedFormat($Pdf, 17) }  # wdExportFormatPDF
    $belge.Close()
    Write-Output "SAYFA=$sayfa"
} finally {
    $word.Quit()
    [System.Runtime.InteropServices.Marshal]::ReleaseComObject($word) | Out-Null
}
