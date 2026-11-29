import { chartLibrary, emptyChartColor, limits, metrics, palette } from '../config.js';

let library;
const day = 86400000;
const hour = day / 24;
export function summarize(rows) {
    return metrics.map(([key,label,color,icon]) => {
        const known = rows.filter(row => row[key] != null);
        const total = known.reduce((sum,row) => sum + row[key],0);
        return {key,label,color,icon,total:known.length ? total : null, coverage:known.length,
            average:known.length ? total / known.length : null};
    });
}

export function activity(rows) {
    const dates = rows.map(row => row.timestamp).filter(value => value != null).sort((a,b) => a-b);
    if (!dates.length) return [];
    const span = dates.at(-1) - dates[0];
    const unit = span < 2 * day ? 'hour' : span <= 90 * day ? 'day' : span <= 5 * 365 * day ? 'month' : 'year';
    function bucket(time) {
        const date = new Date(time);
        if (unit === 'year') return Date.UTC(date.getUTCFullYear(),0);
        if (unit === 'month') return Date.UTC(date.getUTCFullYear(),date.getUTCMonth());
        const size = unit === 'hour' ? hour : day;
        return Math.floor(time/size)*size;
    }
    const counts = new Map();
    for (const date of dates) {
        const key = bucket(date);
        counts.set(key,(counts.get(key) ?? 0)+1);
    }
    const rowsByTime = [];
    for (let time = bucket(dates[0]), end = bucket(dates.at(-1)); time <= end;) {
        rowsByTime.push([time,counts.get(time) ?? 0]);
        const date = new Date(time);
        if (unit === 'month') date.setUTCMonth(date.getUTCMonth()+1);
        if (unit === 'year') date.setUTCFullYear(date.getUTCFullYear()+1);
        time = unit === 'hour' ? time+hour : unit === 'day' ? time+day : +date;
    }
    return rowsByTime;
}

export function hours(rows, local) {
    const counts = Array(24).fill(0);
    for (const {timestamp} of rows) {
        if (timestamp == null) continue;
        const date = new Date(timestamp);
        counts[local ? date.getHours() : date.getUTCHours()]++;
    }
    return counts;
}

const text = (tag,value) => Object.assign(document.createElement(tag),{textContent:value});
export function chart(title, description, option, fallback, onSelect) {
    const card = document.createElement('section');
    card.className = 'chart-card';
    card.append(text('h3',title),text('p',description));
    if (!option) {
        card.append(text('p','No reported data for this chart.'));
        return card;
    }
    const graph = document.createElement('div');
    graph.className = 'chart';
    graph.setAttribute('aria-hidden','true');
    const details = document.createElement('details');
    details.append(text('summary','View chart data'));
    const list = document.createElement('ul');
    for (const [label,value,action] of fallback) {
        const item = text('li',label + ' · ' + value);
        if (action && onSelect) {
            const button = text('button','Open ' + label);
            button.onclick = () => onSelect(action);
            item.append(' ',button);
        }
        list.append(item);
    }
    details.append(list);
    card.append(graph);
    if (fallback.length) card.append(details);
    const observer = new IntersectionObserver(async ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        try {
            const echarts = await (library ??= import(globalThis.CHART_LIBRARY_OVERRIDE || chartLibrary));
            if (!graph.isConnected) return;
            const instance = echarts.init(graph);
            const base = () => ({
                color:palette, animation:false, textStyle:{color:getComputedStyle(graph).color},
                tooltip:{confine:true,renderMode:'richText'}, grid:{left:12,right:20,top:20,bottom:34,containLabel:true},
                aria:{enabled:true}
            });
            const themed = () => {
                const color = getComputedStyle(graph).color;
                const axes = Object.fromEntries(['xAxis','yAxis'].filter(key=>option[key]).map(key=>[key,{
                    ...option[key],axisLabel:{...option[key].axisLabel,color},nameTextStyle:{color}
                }]));
                return {...base(),...option,...axes};
            };
            instance.setOption(themed());
            instance.on('click', event => onSelect?.(event.data?.action));
            const resize = new ResizeObserver(() => instance.resize());
            resize.observe(graph);
            const theme = () => {
                const next=themed();
                const update={textStyle:next.textStyle};
                for (const axis of ['xAxis','yAxis']) if (next[axis]) {
                    update[axis]={axisLabel:next[axis].axisLabel,nameTextStyle:next[axis].nameTextStyle};
                }
                instance.setOption(update);
            };
            document.addEventListener('themechange',theme);
            graph.addEventListener('chartdispose',() => {
                resize.disconnect();
                document.removeEventListener('themechange',theme);
                instance.dispose();
            },{once:true});
        } catch {
            graph.hidden = true;
            details.open = true;
        }
    });
    observer.observe(graph);
    graph.addEventListener('chartdispose',() => observer.disconnect(),{once:true});
    return card;
}

export function disposeCharts(root) {
    for (const graph of root.querySelectorAll('.chart')) graph.dispatchEvent(new Event('chartdispose'));
}

export function timeline(rows, compact = false) {
    const points = activity(rows);
    return chart(compact ? 'Recent posting cadence' : 'Posting activity','Posts per interval · UTC',points.length ? {
        xAxis:{type:'time',axisLabel:{hideOverlap:true}}, yAxis:{minInterval:1},
        dataZoom:!compact && points.length > 3 ? [{type:'inside'},{type:'slider',height:16,bottom:0}] : [],
        series:[{type:'line',smooth:true,showSymbol:points.length === 1,data:points,
            areaStyle:{color:{type:'linear',x:0,y:0,x2:0,y2:1,colorStops:[{offset:0,color:palette[0]},{offset:1,color:'transparent'}]}}}],
        useUTC:true
    } : null,points.map(([date,total]) => [new Date(date).toISOString(),total]));
}

export function ranked(title, description, values, onSelect) {
    const items = values.slice(0,limits.chart).reverse();
    return chart(title,description,items.length ? {
        xAxis:{minInterval:1}, yAxis:{type:'category',data:items.map(item=>item[0]),axisLabel:{width:112,overflow:'truncate'}},
        series:[{type:'bar',data:items.map(([,value,action],i)=>({value,action,itemStyle:{color:palette[i%palette.length]}}))}]
    } : null,values.slice(0,limits.chart),onSelect);
}

export function analytics(rows, inspect, select) {
    const summary = summarize(rows);
    const engagement = summary.filter(item=>item.total != null);
    const total = engagement.reduce((sum,item)=>sum+item.total,0);
    const breakdown = chart('Engagement breakdown','Share of reported likes, reposts and replies',total ? {
        series:[{type:'pie',radius:['45%','73%'],data:engagement.map(item=>({
            name:item.label,value:item.total,action:item.key,itemStyle:{color:palette[item.color]}
        })),label:{show:false}}]
    } : null,engagement.map(item=>[item.label,item.total,item.key]),key=>{
        if (key) select(metrics.find(([id])=>id===key)[1]+' greater than zero',row=>row[key]>0);
    });
    const coverage = document.createElement('ul');
    for (const item of summary) {
        const avg = item.average?.toLocaleString(undefined,{maximumFractionDigits:1}) ?? 'Unavailable';
        coverage.append(text('li',item.label + ' · ' + (total && item.total != null ? (100*item.total/total).toFixed(1)+'% · ' : '') +
            avg + ' avg · ' + item.coverage + '/' + rows.length + ' posts'));
    }
    breakdown.append(coverage);
    const authors = new Map();
    for (const row of rows) if (row.author) {
        const name = row.author.toLowerCase();
        authors.set(name,(authors.get(name) ?? 0)+1);
    }
    const authorRows = [...authors].sort((a,b)=>b[1]-a[1]).map(([name,value])=>['@'+name,value,name]);
    const hourPanel = document.createElement('section');
    const control = text('button','Show local hours');
    control.type='button';
    let local = false;
    function drawHours() {
        disposeCharts(hourPanel);
        const values = hours(rows,local);
        const labels = values.map((_,i)=>String(i).padStart(2,'0')+':00');
        const graph = chart('Posting hours',local ? 'Local time' : 'UTC',rows.some(row=>row.timestamp!=null) ? {
            xAxis:{type:'category',data:labels,axisLabel:{interval:3}},
            yAxis:{type:'category',data:['Posts']},
            visualMap:{show:false,min:0,max:Math.max(1,...values),inRange:{color:[emptyChartColor,palette[4]]}},
            series:[{type:'heatmap',data:values.map((value,i)=>({value:[i,0,value],action:value ? {hour:i} : null}))}]
        } : null,labels.map((label,i)=>[label,values[i],values[i] ? {hour:i} : null]),action=>{
            if (!action) return;
            const isLocal=local;
            select(labels[action.hour]+' '+(isLocal?'local':'UTC'),row=>{
                if (row.timestamp==null) return false;
                const date=new Date(row.timestamp);
                return (isLocal?date.getHours():date.getUTCHours())===action.hour;
            });
        });
        hourPanel.replaceChildren(control,graph);
        control.textContent = local ? 'Show UTC hours' : 'Show local hours';
    }
    control.onclick = () => {local = !local;drawHours();};
    drawHours();
    const points = rows.filter(row=>row.likes!=null && row.reposts!=null);
    const scatter = chart('Likes and reposts','Bubble size reflects reported replies. Select a point to inspect the tweet.',points.length ? {
        xAxis:{name:'Likes',nameLocation:'middle',nameGap:24},yAxis:{name:'Reposts'},
        series:[{type:'scatter',symbolSize:value=>value[2] == null ? 8 : Math.min(36,8+Math.sqrt(value[2])),
            data:points.map(row=>({name:row.author ? '@'+row.author : row.id,value:[row.likes,row.reposts,row.replies],action:row.id}))}]
    } : null,points.map(row=>['Tweet '+row.id,row.likes+' likes, '+row.reposts+' reposts, '+(row.replies ?? 'unavailable')+' replies',row.id]),inspect);
    const kpis = document.createElement('div');
    kpis.className = 'kpis';
    const eligible = rows.filter(row=>row.views>0 && metrics.every(([key])=>row[key]!=null));
    const rate = eligible.length ? (eligible.reduce((sum,row)=>sum+metrics.reduce((total,[key])=>total+row[key],0)/row.views,0)*100/eligible.length).toFixed(2)+'%' : 'Unavailable';
    const entries = [['Total posts',rows.length,'Returned results',0,'▤'],...summary.map(item=>[
        'Total '+item.label.toLowerCase(),item.total,item.coverage+'/'+rows.length+' reported',item.color,item.icon
    ]),['Avg. engagement rate',rate,eligible.length+'/'+rows.length+' with views and all counts',5,'%']];
    for (const [label,value,caption,color,icon] of entries) {
        const card = document.createElement('div');
        card.style.setProperty('--metric-color',palette[color]);
        const heading = text('span',label);
        const marker = text('span',icon+' ');
        marker.setAttribute('aria-hidden','true');
        heading.prepend(marker);
        card.append(heading,text('strong',value?.toLocaleString() ?? 'Unavailable'),text('small',caption));
        kpis.append(card);
    }
    const grid = document.createElement('div');
    const terms=new Map();
    const tokens=row=>new Set(row.text.toLowerCase().match(/[#@][\p{L}\p{N}_\p{M}]+/gu) ?? []);
    for (const row of rows) for (const token of tokens(row)) terms.set(token,(terms.get(token) ?? 0)+1);
    const rankedTerms=[...terms].sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0])).map(([term,total])=>[term,total,term]);
    grid.className = 'chart-grid analytics-grid';
    grid.append(timeline(rows),breakdown,ranked('Most active authors','Posts per author · Select to filter results',authorRows,name=>{
        if (name) select('@'+name,row=>row.author?.toLowerCase()===name);
    }),hourPanel,scatter);
    if (rankedTerms.length) grid.append(ranked('Top hashtags and mentions','Posts containing each term · Select to filter results',rankedTerms,term=>{
        if (term) select(term,row=>tokens(row).has(term));
    }));
    const root = document.createElement('div');
    root.append(kpis,grid);
    return root;
}
