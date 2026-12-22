import 'dart:js_interop';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:web/web.dart' as web;

class DocumentPdfPreview extends StatefulWidget {
  final Uint8List bytes;
  const DocumentPdfPreview({super.key, required this.bytes});

  @override
  State<DocumentPdfPreview> createState() => _DocumentPdfPreviewState();
}

class _DocumentPdfPreviewState extends State<DocumentPdfPreview> {
  late final String _url;

  @override
  void initState() {
    super.initState();
    _url = web.URL.createObjectURL(web.Blob(
      [widget.bytes.toJS].toJS,
      web.BlobPropertyBag(type: 'application/pdf'),
    ));
  }

  @override
  void dispose() {
    web.URL.revokeObjectURL(_url);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => HtmlElementView.fromTagName(
        tagName: 'iframe',
        onElementCreated: (element) {
          final frame = element as web.HTMLIFrameElement;
          frame.src = _url;
          frame.title = 'معاينة وثيقة PDF';
          frame.style.cssText = 'width:100%;height:100%;border:0';
        },
      );
}
