#!/usr/bin/env python3

import unittest

from input_parser import normalize_user_input_to_url


class InputParserTests(unittest.TestCase):
    def test_direct_url_passthrough(self) -> None:
        url = "https://v.douyin.com/WhGfR2Yrg44/"
        self.assertEqual(normalize_user_input_to_url(url), url)

    def test_extract_from_douyin_share_text(self) -> None:
        share_text = (
            "9.48 IVl:/ 08/18 x@S.yg 《泰囧》笑到肚子疼，黄渤王宝强徐峥强强联合 "
            "# 喜剧 # 黄渤 # 王宝强 # 抖音精选  https://v.douyin.com/WhGfR2Yrg44/ "
            "复制此链接，打开Dou音搜索，直接观看视频！"
        )

        self.assertEqual(
            normalize_user_input_to_url(share_text),
            "https://v.douyin.com/WhGfR2Yrg44/",
        )

    def test_extract_without_scheme(self) -> None:
        share_text = "抖音分享：v.douyin.com/WhGfR2Yrg44/ 复制此链接"
        self.assertEqual(
            normalize_user_input_to_url(share_text),
            "https://v.douyin.com/WhGfR2Yrg44/",
        )

    def test_extract_url_with_trailing_punctuation(self) -> None:
        share_text = "这是链接（https://v.douyin.com/WhGfR2Yrg44/），快看"
        self.assertEqual(
            normalize_user_input_to_url(share_text),
            "https://v.douyin.com/WhGfR2Yrg44/",
        )

    def test_invalid_input_returns_none(self) -> None:
        self.assertIsNone(normalize_user_input_to_url("纯文本，没有链接"))


if __name__ == "__main__":
    unittest.main()
