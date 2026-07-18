/**
 * Stub untuk @mediapipe/pose. `@tensorflow-models/pose-detection`
 * mengimpor `Pose` dari paket ini secara statis untuk dukungan model
 * BlazePose, tapi proyek ini hanya memakai MoveNet — binding `Pose` tidak
 * pernah benar-benar dipanggil saat runtime. Paket asli @mediapipe/pose
 * mengirim bundel UMD lama tanpa named export ESM, sehingga Turbopack
 * gagal me-resolve `Pose` darinya. Stub ini hanya memuaskan import statis
 * itu agar bundling berhasil.
 */
export class Pose {
  constructor() {
    throw new Error(
      '@mediapipe/pose stub dipanggil saat runtime — proyek ini hanya memakai MoveNet, bukan BlazePose.',
    );
  }
}
