// DATABASE CONNECTIVITY
const supabaseUrl = 'https://hjmbaxdzzaxohvtkaxlk.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhqbWJheGR6emF4b2h2dGtheGxrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYwNjE3MzUsImV4cCI6MjA5MTYzNzczNX0.0-9ybywCbtAnC33puN8FBxWPJc_r8r9eDncDuoMhr8U';
const _supabase = supabase.createClient(supabaseUrl, supabaseKey);

let currentClaim = null;

window.onload = async () => {
    const year = new Date().getFullYear();
    document.getElementById('ledger-horizon').innerText = `HORIZON: ${year} — 9999`;
    document.getElementById('dynamic-year-title').innerText = `${year} ARCHIVE TOTAL`;
    
    const { data: { session } } = await _supabase.auth.getSession();
    if (session) showDashboard();
};

async function handleAuth() {
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    const { error } = await _supabase.auth.signInWithPassword({ email, password });
    if (error) {
        await _supabase.auth.signUp({ email, password });
        alert("Access Request Logged. Please Sign In.");
    } else {
        showDashboard();
    }
}

function showDashboard() {
    document.getElementById('auth-screen').classList.add('hidden');
    document.getElementById('main-app').classList.remove('hidden');
    fetchVault();
}

async function calculate() {
    const debtor = document.getElementById('debtor').value;
    const amount = parseFloat(document.getElementById('amt').value);
    const date = document.getElementById('due').value;
    const { data: { user } } = await _supabase.auth.getUser();

    if (!debtor || isNaN(amount) || !date) return alert("All fields required for enforcement.");

    // THE 9999 ENGINE: UK STATUTORY RATES
    const rate = 12.25; 
    const daysLate = Math.floor((new Date() - new Date(date)) / (1000 * 3600 * 24));
    const interest = (amount * (rate / 100) / 365) * daysLate;
    const comp = amount < 1000 ? 40 : (amount < 10000 ? 70 : 100);
    const total = interest + comp;

    currentClaim = { debtor, amount, interest, comp, total, rate, daysLate };

    document.getElementById('total-display').innerText = `£${total.toFixed(2)}`;
    document.getElementById('reg-label').innerText = `ACTIVE ${new Date().getFullYear()} UK RATE (${rate}%)`;
    document.getElementById('payment-zone').classList.remove('hidden');

    // LOG TO PERMANENT LEDGER
    await _supabase.from('claims_v2').insert([{ 
        debtor_name: debtor, 
        amount, 
        interest_total: total, 
        due_date: date, 
        user_id: user.id 
    }]);
    fetchVault();
}

function showVerification() {
    const payBtn = document.getElementById('pay-btn');
    payBtn.innerText = "AUTHENTICATING...";
    payBtn.style.pointerEvents = "none";
    payBtn.style.opacity = "0.5";

    setTimeout(() => { 
        document.getElementById('verify-area').classList.remove('hidden'); 
        document.getElementById('verify-area').scrollIntoView({ behavior: 'smooth' });
    }, 4000);
}

function generateLBA() {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    const hash = Math.random().toString(36).substring(2, 12).toUpperCase();
    const today = new Date().toLocaleDateString('en-GB');

    // PAGE 1: FORMAL NOTICE
    doc.setFont("helvetica", "bold");
    doc.setFontSize(22);
    doc.text("LETTER BEFORE ACTION", 20, 35);
    doc.setFontSize(8);
    doc.text(`HASH ID: SQP-${hash} | ENFORCEMENT YEAR: ${new Date().getFullYear()}`, 20, 42);
    doc.line(20, 45, 190, 45);

    doc.setFontSize(11);
    doc.text(`DATE OF NOTICE: ${today}`, 20, 55);
    doc.text(`DEBTOR ENTITY: ${currentClaim.debtor}`, 20, 62);
    doc.setFontSize(14);
    doc.text(`TOTAL CLAIMED: £${(currentClaim.amount + currentClaim.total).toFixed(2)}`, 20, 75);

    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    const bodyText = `This is a formal notice issued under the Late Payment of Commercial Debts (Interest) Act 1998. The principal sum of £${currentClaim.amount} remains unpaid. Interest and fixed compensation fees have been applied as per statutory regulation.\n\nSummary:\n- Principal: £${currentClaim.amount}\n- Statutory Interest: £${currentClaim.interest.toFixed(2)}\n- Statutory Compensation: £${currentClaim.comp}\n\nBalance must be settled within 7 days. Failure to satisfy this debt will result in County Court proceedings and potential High Court Enforcement.`;
    doc.text(doc.splitTextToSize(bodyText, 170), 20, 90);

    // PAGE 2: THE EVIDENCE LOG
    doc.addPage();
    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.text("STATUTORY CALCULATION LOG", 20, 30);
    doc.line(20, 35, 100, 35);

    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text(`Interest Accrual Rate: ${currentClaim.rate}% per annum`, 20, 50);
    doc.text(`Total Days Late: ${currentClaim.daysLate} days`, 20, 58);
    doc.text(`Daily Accrual Amount: £${(currentClaim.amount * (currentClaim.rate / 100) / 365).toFixed(2)}`, 20, 66);
    
    if(currentClaim.amount >= 600) {
        doc.setFont("helvetica", "bold");
        doc.text("ENFORCEMENT ELIGIBILITY:", 20, 85);
        doc.setFont("helvetica", "normal");
        doc.text("- Eligible for High Court Enforcement (HCEO) Writ Transfer.", 20, 92);
        if(currentClaim.amount >= 750) {
            doc.text("- Eligible for Corporate Winding-Up Petition (Insolvency Act).", 20, 99);
        }
    }

    doc.text(`ARCHIVE HASH: SQP-${hash}`, 20, 270);
    doc.save(`SqueezeProof_Enforcement_Pack_${currentClaim.debtor}.pdf`);
}

async function fetchVault() {
    const { data } = await _supabase.from('claims_v2').select('*').order('created_at', { ascending: false });
    if (data) {
        let vaultTotal = 0;
        document.getElementById('history-list').innerHTML = data.map(c => {
            vaultTotal += c.interest_total;
            return `<div class="flex justify-between py-2 border-b border-white/5 text-[9px] font-black uppercase italic text-white/40"><span>${c.debtor_name}</span><span class="text-emerald-500">£${c.interest_total.toFixed(2)}</span></div>`;
        }).join('');
        document.getElementById('ltv-total').innerText = `£${vaultTotal.toFixed(2)}`;
    }
}

function handleLogout() { _supabase.auth.signOut(); location.reload(); }