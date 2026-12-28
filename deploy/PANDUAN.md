# Deploy Haltward ke VPS

Butuh: VPS Ubuntu 22.04+, Debian 12+, atau AlmaLinux/Rocky/CentOS 8+ (RAM 1 GB cukup), akses root/sudo, dan domain.

1. Di pengelola domain, buat **A record** yang mengarah ke IP VPS. Tunggu sampai aktif.
2. Di laptop, buat dan kirim paketnya:

       cd C:\laragon\www\haltward
       node deploy/pack.mjs
       scp deploy/haltward-vps.tar.gz root@IP_VPS:/root/

3. Di VPS (`ssh root@IP_VPS`):

       mkdir -p haltward && tar -xzf haltward-vps.tar.gz -C haltward
       bash haltward/deploy/setup.sh domainkamu.com

   Skrip meminta kata sandi `/studio`. Pakai yang baru.

## Memperbarui
Ulangi langkah 2 dan 3. Kata sandi, CA, dan rekaman tidak hilang.

## Perintah di VPS
    systemctl status haltward haltward-recorder     sedang jalan atau tidak
    journalctl -u haltward -n 50                    catatan error
    systemctl restart haltward                      nyalakan ulang
    cd /opt/haltward && sudo -u haltward $(command -v node || echo /opt/haltward-node/bin/node) recorder/record.mjs --status

Cadangkan folder `/var/lib/haltward` (kata sandi, CA, rekaman).

Kalau nginx sudah terpasang, skrip hanya menambah `/etc/nginx/conf.d/haltward.conf`; website lain tidak disentuh. Setelah itu nyalakan HTTPS: `certbot --nginx -d domainkamu.com`.
Kembali ke versi sebelumnya: `systemctl stop haltward haltward-recorder && mv /opt/haltward /opt/haltward.bad && mv /opt/haltward.old /opt/haltward && systemctl start haltward haltward-recorder`

**VPS dengan router SNI di port 443**: jangan pakai `certbot --nginx`, website lain bisa ikut mati. Pakai `deploy/nginx-sni.conf`.
