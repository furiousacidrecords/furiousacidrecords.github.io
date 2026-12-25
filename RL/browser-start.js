// The original program restores its own window after Wine has opened the desktop.
// Wait for its first painted title bar before pressing the native maximize button.
(() => {
    const probe = document.createElement("canvas");
    probe.width = Math.max(canvas.width, labWidth);
    probe.height = 1;
    const pixels = probe.getContext("2d", {willReadFrequently:true});
    const near = (row, x, color, tolerance = 8) =>
        color.every((value, channel) => Math.abs(row[x * 4 + channel] - value) <= tolerance);
    const loader = document.getElementById("lab-loader");
    let pressed=false, visibleSince=0;
    const timer = setInterval(() => {
        if (!statusLabel.hidden || canvas.width < 800 || canvas.height < 600) return;
        function scan(y) {
            pixels.drawImage(canvas, 0, y, canvas.width, 1, 0, 0, canvas.width, 1);
            return pixels.getImageData(0, 0, canvas.width, 1).data;
        }
        // Only trim a recognized maximized Windows title bar. Never hide a menu.
        const w=canvas.width;
        const bar=scan(9);
        const menu=scan(23);
        if (near(bar,Math.round(w*.30),[57,86,146],14) &&
            near(bar,Math.round(w*.75),[131,165,210],14) &&
            near(menu,Math.round(w*.4),[212,208,200],12)) {
            titleInset=classic ? 0 : 19;
            sizeDesktop();
            loader?.remove();
            clearInterval(timer);
            return;
        }
        if (!visibleSince) visibleSince=performance.now();
        // Older window positions and modal dialogs need an unobscured fallback.
        if (performance.now()-visibleSince > (classic ? 6000 : 120000)) loader?.remove();
        if (pressed || (classic && !near(scan(300),550,[255,255,255]))) return;
        // Match the restored title gradient, desktop background and button position together.
        const title = scan(110);
        if (!near(title, 25, [58,110,165]) || !near(title,380,[74,104,161],12) ||
            !near(title,730,[161,196,235],12)) return;
        pressed=true;
        const bounds=canvas.getBoundingClientRect();
        const x=bounds.left + bounds.width * 776/canvas.width;
        const y=bounds.top + bounds.height * 112/canvas.height;
        mouse("mousemove",x,y,0,0);
        mouse("mousedown",x,y,0,1);
        setTimeout(()=>mouse("mouseup",x,y,0,0),70);
    }, 350);
    setTimeout(()=>clearInterval(timer), 10 * 60 * 1000);
    window.addEventListener("pagehide",event=>{if (!event.persisted) clearInterval(timer);});
})();
