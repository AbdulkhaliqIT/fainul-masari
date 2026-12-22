import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

class DocumentPdfPreview extends StatefulWidget {
  final Uint8List bytes;
  const DocumentPdfPreview({super.key, required this.bytes});

  @override
  State<DocumentPdfPreview> createState() => _DocumentPdfPreviewState();
}

class _DocumentPdfPreviewState extends State<DocumentPdfPreview> {
  late final Future<Uint8List?> _firstPage;

  @override
  void initState() {
    super.initState();
    _firstPage = const MethodChannel('masari/document_preview')
        .invokeMethod<Uint8List>('renderPdf', widget.bytes);
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<Uint8List?>(
        future: _firstPage,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snapshot.data == null) {
            return const Center(child: Text('تعذر عرض صفحة PDF على هذا الجهاز.'));
          }
          return InteractiveViewer(child: Image.memory(snapshot.data!));
        },
      );
}
