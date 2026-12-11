"""
make-font.py ── 把一個很大的中文字型，縮成只含「本站用到的字」的小檔案。

為什麼要做這件事？
  完整的 Noto Serif TC 有好幾萬個字、十幾 MB。這個網站只用到幾百個字，
  只留下用得到的字，檔案就小到可以跟著網站一起走，離線也能顯示。
  替訪客省流量、省等待，也是一種「給人方便」。

怎麼用（只有改了網站文字、出現新的字時才需要重跑）：
  uv run --with fonttools --with brotli python tools/make-font.py 路徑/NotoSerifTC-VF.ttf

它會產生兩個檔案：
  fonts/sg-serif.woff2   縮小後的字型
  js/glyphs.js           字型裡有哪些字（好話卡用它來判斷要不要換成系統字型）

字型來源：Noto Serif TC，SIL Open Font License 1.1，可以自由修改與散布。
"""
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent

# 訪客在好話卡上可能會打的常用字。多收一些，卡片上的字體才會一致。
COMMON = """
的一是不了人我在有他這為之大來以個中上們到說國和地也子時道出而要於就下得可你年生自會那後能對著事其裡所去行過家十用發天如然作方成者多日都三小軍二無同麼經法當起與好看學進種將還分此心前面又定見只主沒公從
知全兩把長現樣相機點高理意體實開關情明動頭本些美話力問外因最間手什新身工內已被第正由感很想加名戰但產信更太位四次業才並電入門氣與東性給真幾月水重少書先口結果打老回西或許代平表安場走目向望聲常變光合路通直特比反帶
物放記題活解度接完員愛清原百世風今利便色處原該利任流白師命至元保至各及山式語言風笑喜歡希望謝謝辛苦加油厲害認真努力朋友同學老師爸媽哥姊弟妹陪伴幫忙溫暖勇敢堅強慢慢相信支持感恩祝福平安健康快樂幸福夢想未來一起
永遠記得讓請別怕沒關係做事細心貼心可靠棒讚厲佩服欣賞微笑擁抱照顧體諒包容耐心鼓勵肯定值得驕傲進步成長珍惜緣分遇見因為所以雖然但是如果總是每次那天昨今明早晚安午夜晨星月亮太陽雨雪花草樹木海河湖燈火熱冷甜酸苦辣
吃喝玩樂睡醒跑跳唱聽讀寫畫考試課業作報告專實習場班級組隊社團比賽練習表演畢業典禮假期旅行回家校園教室工廠車站便當飲料珍珠奶茶雞排火鍋咖啡蛋糕生日禮物卡片訊息電話手機網路遊戲電影音樂歌曲球籃棒羽桌排足泳
阿哲小明華美玲芳婷怡君雅惠宗翰承恩宇軒柏翔冠廷家豪志偉俊傑建宏淑芬麗秀英佩珊宜欣雯琪瑜萱妤涵晴彤芸柔安宸睿祐辰彥廷凱鈞勛霖澤楷瑋皓翊
０１２３４５６７８９，。！？、；：「」『』（）《》…—～·・／＋％＃＆＠＊　　　⋯﹐﹑﹒
"""
ASCII = "".join(chr(c) for c in range(0x20, 0x7F))


def site_chars() -> set[str]:
    """把網站所有檔案裡出現過的字都收集起來。"""
    chars: set[str] = set()
    for pattern in ("*.html", "css/*.css", "js/*.js"):
        for f in ROOT.glob(pattern):
            if f.name == "glyphs.js":
                continue
            chars.update(f.read_text(encoding="utf-8"))
    return chars


def main() -> None:
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    src = Path(sys.argv[1])
    wanted = {c for c in site_chars() | set(COMMON) | set(ASCII) if c.isprintable() or c == "　"}

    opts = subset.Options()
    opts.flavor = "woff2"
    opts.layout_features = ["kern", "liga", "locl", "vert", "palt", "halt"]
    opts.hinting = False
    opts.desubroutinize = True
    opts.notdef_outline = True
    opts.name_IDs = [1, 2, 3, 4, 6, 13, 14]      # 保留名稱與授權資訊
    font = subset.load_font(str(src), opts)
    sub = subset.Subsetter(opts)
    sub.populate(unicodes=[ord(c) for c in wanted])
    sub.subset(font)
    out = ROOT / "fonts" / "sg-serif.woff2"
    subset.save_font(font, str(out), opts)

    # 實際收進去的字（原字型沒有的字會被跳過）
    cmap = TTFont(str(out)).getBestCmap()
    have = sorted(chr(c) for c in cmap if c > 0x7F)
    js = ROOT / "js" / "glyphs.js"
    js.write_text(
        "/* 這個檔案由 tools/make-font.py 自動產生：字型裡收錄的字。 */\n"
        "(window.SG = window.SG || {}).glyphs = " + repr("".join(have)).replace("\\u3000", "　") + ";\n",
        encoding="utf-8",
    )
    missing = sorted(c for c in wanted if ord(c) not in cmap and c.strip())
    print(f"收錄 {len(cmap)} 個字，檔案 {out.stat().st_size / 1024:.0f} KB")
    if missing:
        print("原字型沒有這些字（會改用系統字型顯示）：", "".join(missing))


if __name__ == "__main__":
    main()
