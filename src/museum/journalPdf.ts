import {PDFDocument} from 'pdf-lib';

export async function downloadSheetPdf(file:File){
  const pdf=await PDFDocument.create();
  const image=await pdf.embedPng(await file.arrayBuffer());
  pdf.addPage([450,600]).drawImage(image,{x:0,y:0,width:450,height:600});
  const blob=new Blob([new Uint8Array(await pdf.save()).buffer],{type:'application/pdf'});
  const url=URL.createObjectURL(blob),link=document.createElement('a');
  link.href=url;link.download='My Museo－看展拼貼.pdf';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
