"""Public ARCHIVE workspace. Run with streamlit run dashboard.py."""
import streamlit as st

st.set_page_config(
    page_title="ARCHIVE · 选品与估价", page_icon="A", layout="wide", initial_sidebar_state="collapsed"
)
from studio.cloud import render

st.markdown(
    """
<style>
.stApp {background:#f9f9f6}
[data-testid="stHeader"] {display:none}
[data-testid="stMainBlockContainer"] {
    max-width:1600px; padding:0 clamp(14px,4vw,64px) 3rem;
}
@media(max-width:760px) {
    [data-testid="stMainBlockContainer"] {padding-top:0;}
}
</style>
""",
    unsafe_allow_html=True,
)
render()
